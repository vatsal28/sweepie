import { app, ipcMain, screen, shell } from 'electron';
import { exec } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  getCustomCharactersDir,
  getSandboxDir,
  loadSettings,
  PROTECTED_NAMES,
  saveSettings
} from '../core/config';
import { executeSweepActions } from '../core/executor';
import { computeNeatIconLayout } from '../core/iconArranger';
import {
  buildSandboxIconLayout,
  ensureSandboxDesktop,
  resetSandboxDesktop
} from '../core/sandbox';
import { scanDesktop } from '../core/scanner';
import { listUndoSessions, undoSession } from '../core/undoJournal';
import type {
  DesktopIconPoint,
  OverlayCommand,
  SavedIconPosition,
  SweepAction,
  SweepProgressEvent,
  SweepSettings
} from '../core/types';
import { loadCustomCharacterPacks } from '../platform/customCharacters';
import {
  createDesktopPositionSession,
  getWindowsDesktopIcons,
  restoreFromWindowsRecycleBin,
  restoreWindowsDesktopIconPositions
} from '../platform/windowsIcons';
import type { AppWindows } from './windows';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getSweepPauseMs(speed: SweepSettings['animationSpeed']): number {
  switch (speed) {
    case 'cozy':
      return 850;
    case 'zippy':
      return 320;
    default:
      return 580;
  }
}

export function registerIpcHandlers(windows: AppWindows): {
  switchCharacter: (characterId: string) => Promise<void>;
  toggleQuietMode: () => Promise<void>;
  undoLastSweep: () => Promise<void>;
  resetSandbox: () => Promise<DesktopIconPoint[]>;
  sendToOverlay: (cmd: OverlayCommand) => void;
  dispose: () => void;
} {
  let activeAbort: AbortController | null = null;
  let arrivalWaiter: { actionId: string; resolve: () => void } | null = null;
  let desktopWatcher: fsSync.FSWatcher | null = null;
  let knownFiles = new Set<string>();
  let suppressWatcherUntil = 0;
  let pendingWatchTimer: NodeJS.Timeout | null = null;
  let pendingWatchFile: string | null = null;

  const sendToOverlay = (cmd: OverlayCommand) => {
    if (!windows.overlay.isDestroyed()) {
      windows.overlay.webContents.send('sweepie:overlay-command', cmd);
    }
  };

  const sendProgress = (ev: SweepProgressEvent) => {
    if (!windows.panel.isDestroyed()) {
      windows.panel.webContents.send('sweepie:sweep-progress', ev);
    }
  };

  const notifyPanelDesktopChanged = (fileName: string) => {
    if (!windows.panel.isDestroyed()) {
      windows.panel.webContents.send('sweepie:desktop-changed', fileName);
    }
  };

  const notifyPanelSettingsChanged = (settings: SweepSettings) => {
    if (!windows.panel.isDestroyed()) {
      windows.panel.webContents.send('sweepie:settings-changed', settings);
    }
  };

  const getActiveRootDir = async (settings: SweepSettings): Promise<string> => {
    if (settings.mode === 'sandbox') {
      return ensureSandboxDesktop(getSandboxDir());
    }
    return app.getPath('desktop');
  };

  const getOverlayWorkArea = () => {
    const area = screen.getPrimaryDisplay().workArea;
    return { width: area.width, height: area.height };
  };

  const refreshSandboxIcons = async (): Promise<DesktopIconPoint[]> => {
    const settings = await loadSettings();
    if (settings.mode !== 'sandbox') {
      sendToOverlay({ type: 'set-sandbox-icons', sandboxIcons: [] });
      return [];
    }
    const sandboxDir = await ensureSandboxDesktop(getSandboxDir());
    const icons = await buildSandboxIconLayout(sandboxDir, getOverlayWorkArea());
    sendToOverlay({ type: 'set-sandbox-icons', sandboxIcons: icons });
    return icons;
  };

  const queryRealIconPos = async (filePath: string): Promise<{ x: number; y: number } | undefined> => {
    const icons = await getWindowsDesktopIcons((pt) => {
      try {
        const dip = screen.screenToDipPoint(pt);
        const origin = screen.getPrimaryDisplay().workArea;
        return { x: dip.x - origin.x, y: dip.y - origin.y };
      } catch {
        return pt;
      }
    });
    const targetLower = path.resolve(filePath).toLowerCase();
    const match = icons.find((i) => path.resolve(i.filePath).toLowerCase() === targetLower);
    return match ? { x: match.x, y: match.y } : undefined;
  };

  const stopDesktopWatcher = () => {
    if (pendingWatchTimer) {
      clearTimeout(pendingWatchTimer);
      pendingWatchTimer = null;
    }
    if (desktopWatcher) {
      try {
        desktopWatcher.close();
      } catch {
        // Ignore close errors
      }
      desktopWatcher = null;
    }
  };

  const startDesktopWatcher = async () => {
    stopDesktopWatcher();
    const settings = await loadSettings();
    const rootDir = await getActiveRootDir(settings);

    try {
      const initial = await fs.readdir(rootDir);
      knownFiles = new Set(initial.map((n) => n.toLowerCase()));
    } catch {
      knownFiles = new Set();
    }

    try {
      desktopWatcher = fsSync.watch(rootDir, { persistent: false }, (_eventType, rawName) => {
        if (!rawName) return;
        const fileName = rawName.toString();
        const lower = fileName.toLowerCase();
        if (PROTECTED_NAMES.has(lower)) return;
        if (Date.now() < suppressWatcherUntil || activeAbort !== null) return;

        // Debounce rapid bursts (e.g. browser downloads or screenshot save)
        pendingWatchFile = fileName;
        if (pendingWatchTimer) clearTimeout(pendingWatchTimer);
        pendingWatchTimer = setTimeout(() => {
          void (async () => {
            const candidate = pendingWatchFile;
            pendingWatchFile = null;
            if (!candidate) return;
            const currentSettings = await loadSettings();
            if (
              !currentSettings.clutterWatchdog ||
              currentSettings.quietMode ||
              Date.now() < suppressWatcherUntil ||
              activeAbort !== null
            ) {
              return;
            }

            const fullPath = path.join(rootDir, candidate);
            const key = candidate.toLowerCase();
            try {
              const st = await fs.lstat(fullPath);
              if (knownFiles.has(key)) return;
              knownFiles.add(key);
              if (st.isSymbolicLink() || st.isDirectory()) return;

              let iconPos: { x: number; y: number } | undefined;
              if (currentSettings.mode === 'sandbox') {
                const icons = await refreshSandboxIcons();
                const found = icons.find((i) => i.fileName.toLowerCase() === key);
                if (found) iconPos = { x: found.x, y: found.y };
              } else {
                iconPos = await queryRealIconPos(fullPath);
              }

              notifyPanelDesktopChanged(candidate);
              sendToOverlay({
                type: 'clutter-spotted',
                spottedFile: { fileName: candidate, filePath: fullPath, iconPos }
              });
            } catch {
              // File was removed or transient; remove from known set
              knownFiles.delete(key);
            }
          })();
        }, 650);
      });
    } catch {
      // Gracefully skip watching if directory is unavailable
    }
  };

  void startDesktopWatcher();

  const waitForOverlayArrival = (actionId: string, timeoutMs: number): Promise<void> => {
    return new Promise((resolve) => {
      if (windows.overlay.isDestroyed()) {
        resolve();
        return;
      }
      const timer = setTimeout(() => {
        if (arrivalWaiter?.actionId === actionId) {
          arrivalWaiter = null;
        }
        resolve();
      }, timeoutMs);

      arrivalWaiter = {
        actionId,
        resolve: () => {
          clearTimeout(timer);
          arrivalWaiter = null;
          resolve();
        }
      };
    });
  };

  ipcMain.on('sweepie:arrived-at-icon', (_event, actionId: string) => {
    if (arrivalWaiter && arrivalWaiter.actionId === actionId) {
      arrivalWaiter.resolve();
    }
  });

  ipcMain.on('sweepie:overlay-ignore-mouse', (_event, ignore: boolean) => {
    if (!windows.overlay.isDestroyed()) {
      windows.overlay.setIgnoreMouseEvents(ignore, { forward: true });
    }
  });

  ipcMain.on('sweepie:open-panel', () => {
    if (!windows.panel.isDestroyed()) {
      if (windows.panel.isMinimized()) windows.panel.restore();
      windows.panel.show();
      windows.panel.setAlwaysOnTop(true);
      windows.panel.focus();
      windows.panel.setAlwaysOnTop(false);
    }
  });

  ipcMain.on('sweepie:open-panel-if-hidden', () => {
    if (!windows.panel.isDestroyed()) {
      if (!windows.panel.isVisible() || windows.panel.isMinimized()) {
        if (windows.panel.isMinimized()) windows.panel.restore();
        windows.panel.show();
        windows.panel.setAlwaysOnTop(true);
        windows.panel.focus();
        windows.panel.setAlwaysOnTop(false);
      }
    }
  });

  ipcMain.on('sweepie:summon-companion', () => {
    sendToOverlay({ type: 'summon' });
  });

  ipcMain.on('sweepie:spawn-dust-bunny', () => {
    sendToOverlay({ type: 'spawn-dust-bunny' });
  });

  ipcMain.handle('sweepie:get-settings', async () => {
    return loadSettings();
  });

  ipcMain.handle('sweepie:save-settings', async (_event, next: SweepSettings) => {
    const prev = await loadSettings();
    const saved = await saveSettings(next);
    sendToOverlay({ type: 'set-settings', settings: saved });
    sendToOverlay({ type: 'set-character', characterId: saved.activeCharacterId });
    await refreshSandboxIcons();
    if (prev.mode !== saved.mode) {
      await startDesktopWatcher();
    }
    return saved;
  });

  ipcMain.handle('sweepie:get-sandbox-icons', async () => {
    return refreshSandboxIcons();
  });

  const handleResetSandbox = async (): Promise<DesktopIconPoint[]> => {
    suppressWatcherUntil = Date.now() + 2500;
    await resetSandboxDesktop(getSandboxDir());
    await startDesktopWatcher();
    return refreshSandboxIcons();
  };

  ipcMain.handle('sweepie:reset-sandbox', handleResetSandbox);

  ipcMain.handle('sweepie:scan-desktop', async () => {
    const settings = await loadSettings();
    const rootDir = await getActiveRootDir(settings);
    const workArea = getOverlayWorkArea();

    let iconPoints: DesktopIconPoint[] = [];
    if (settings.mode === 'sandbox') {
      iconPoints = await buildSandboxIconLayout(rootDir, workArea);
      sendToOverlay({ type: 'set-sandbox-icons', sandboxIcons: iconPoints });
    } else {
      sendToOverlay({ type: 'set-sandbox-icons', sandboxIcons: [] });
      iconPoints = await getWindowsDesktopIcons((pt) => {
        try {
          const dip = screen.screenToDipPoint(pt);
          const origin = screen.getPrimaryDisplay().workArea;
          return { x: dip.x - origin.x, y: dip.y - origin.y };
        } catch {
          return pt;
        }
      });
    }

    return scanDesktop({
      rootDir,
      isSandbox: settings.mode === 'sandbox',
      settings,
      iconPoints
    });
  });

  ipcMain.handle('sweepie:execute-sweep', async (_event, actions: SweepAction[]) => {
    const settings = await loadSettings();
    const rootDir = await getActiveRootDir(settings);
    const selected = actions.filter((a) => a.selected);

    if (activeAbort) {
      activeAbort.abort();
    }
    activeAbort = new AbortController();
    const signal = activeAbort.signal;

    sendProgress({
      phase: 'starting',
      currentIndex: 0,
      total: selected.length
    });

    const sweepPauseMs = getSweepPauseMs(settings.animationSpeed);

    // Snapshot real Windows Desktop icon positions before touching files so Full Undo can restore layout,
    // and refresh every action's live iconPos in exact Electron Overlay DIP coordinates!
    let savedIconPositions: SavedIconPosition[] | undefined;
    let actionsWithLivePos = selected;
    if (settings.mode === 'real') {
      const toOverlayDip = (pt: { x: number; y: number }) => {
        try {
          const dip = screen.screenToDipPoint(pt);
          const origin = screen.getPrimaryDisplay().workArea;
          return { x: Math.round(dip.x - origin.x), y: Math.round(dip.y - origin.y) };
        } catch {
          const disp = screen.getPrimaryDisplay();
          const sf = disp.scaleFactor || 1;
          return {
            x: Math.round(pt.x / sf - disp.workArea.x),
            y: Math.round(pt.y / sf - disp.workArea.y)
          };
        }
      };

      const currentIcons = await getWindowsDesktopIcons(toOverlayDip);
      if (currentIcons.length > 0) {
        savedIconPositions = currentIcons
          .filter((i) => typeof i.rawX === 'number' && typeof i.rawY === 'number')
          .map((i) => ({
            filePath: i.filePath,
            rawX: i.rawX!,
            rawY: i.rawY!
          }));

        const byFullPath = new Map(
          currentIcons.map((i) => [path.resolve(i.filePath).toLowerCase(), i])
        );
        const byName = new Map(
          currentIcons.map((i) => [i.fileName.toLowerCase(), i])
        );

        actionsWithLivePos = selected.map((act) => {
          const match =
            byFullPath.get(path.resolve(act.sourcePath).toLowerCase()) ??
            byName.get(act.fileName.toLowerCase());
          return match ? { ...act, iconPos: { x: match.x, y: match.y } } : act;
        });
      }
    }

    const session = await executeSweepActions({
      rootDir,
      isSandbox: settings.mode === 'sandbox',
      actions: actionsWithLivePos,
      savedIconPositions,
      signal,
      trashFn: async (filePath) => {
        await shell.trashItem(filePath);
      },
      onBeforeAction: async (action, idx, total) => {
        sendProgress({
          phase: 'walking',
          currentIndex: idx,
          total,
          action
        });
        sendToOverlay({
          type: 'start-sweep-step',
          action,
          stepIndex: idx,
          totalSteps: total
        });

        await waitForOverlayArrival(action.id, 4200);
        if (signal.aborted) return;

        sendProgress({
          phase: 'sweeping',
          currentIndex: idx,
          total,
          action
        });
        await delay(sweepPauseMs);
      },
      onAfterAction: async (action, record, idx, total) => {
        sendToOverlay({
          type: 'action-completed',
          action,
          success: record.status !== 'failed'
        });
        sendProgress({
          phase: 'completed',
          currentIndex: idx + 1,
          total,
          action
        });
        await delay(140);
      }
    });

    const wasCancelled = signal.aborted;
    activeAbort = null;
    suppressWatcherUntil = Date.now() + 2000;
    await startDesktopWatcher();

    if (settings.mode === 'sandbox') {
      await refreshSandboxIcons();
    }

    const successCount = session.records.filter((r) => r.status !== 'failed').length;
    if (wasCancelled) {
      sendToOverlay({ type: 'reset-idle' });
      sendProgress({
        phase: 'cancelled',
        currentIndex: session.records.length,
        total: selected.length,
        session
      });
    } else {
      sendToOverlay({
        type: 'sweep-finished',
        promptArrange: successCount > 0,
        summaryText:
          successCount > 0
            ? `All tidy! Cleaned ${successCount} item${successCount === 1 ? '' : 's'} ✨`
            : 'Already sparkling clean! ✨'
      });
      sendProgress({
        phase: 'finished',
        currentIndex: selected.length,
        total: selected.length,
        session
      });
    }

    return session;
  });

  ipcMain.on('sweepie:dismiss-arrange-prompt', () => {
    sendToOverlay({ type: 'dismiss-arrange-prompt' });
  });

  ipcMain.handle('sweepie:arrange-desktop-icons', async () => {
    sendToOverlay({ type: 'dismiss-arrange-prompt' });
    const settings = await loadSettings();

    const toOverlayDip = (pt: { x: number; y: number }) => {
      try {
        const dip = screen.screenToDipPoint(pt);
        const origin = screen.getPrimaryDisplay().workArea;
        return { x: Math.round(dip.x - origin.x), y: Math.round(dip.y - origin.y) };
      } catch {
        return pt;
      }
    };

    if (settings.mode === 'sandbox') {
      const sandboxDir = await ensureSandboxDesktop(getSandboxDir());
      const workArea = getOverlayWorkArea();
      const rawIcons = await buildSandboxIconLayout(sandboxDir, workArea);
      const arrangedTargets = await computeNeatIconLayout({
        icons: rawIcons.map((i) => ({ ...i, spacingX: 104, spacingY: 108 })),
        workAreaHeightPx: workArea.height
      });

      const liveIcons = rawIcons.map((i) => ({ ...i }));
      const byPath = new Map(liveIcons.map((i) => [i.filePath.toLowerCase(), i]));
      let movedCount = 0;

      for (let idx = 0; idx < arrangedTargets.length; idx++) {
        const target = arrangedTargets[idx];
        const cur = byPath.get(target.filePath.toLowerCase());
        if (!cur) continue;
        const toX = Math.min(workArea.width - 120, Math.max(40, target.rawX));
        const toY = Math.max(48, target.rawY);
        if (Math.hypot(toX - cur.x, toY - cur.y) <= 10) continue;

        const stepId = `arr-${Date.now()}-${idx}`;
        sendToOverlay({
          type: 'arrange-step',
          arrangeStep: {
            stepId,
            fileName: cur.fileName,
            filePath: cur.filePath,
            fromPos: { x: cur.x, y: cur.y },
            toPos: { x: toX, y: toY }
          }
        });
        await waitForOverlayArrival(stepId, 5000);
        cur.x = toX;
        cur.y = toY;
        movedCount++;
        sendToOverlay({
          type: 'set-sandbox-icons',
          sandboxIcons: liveIcons.map((i) => ({ ...i }))
        });
        await delay(90);
      }

      sendToOverlay({
        type: 'arrange-completed',
        summaryText:
          movedCount > 0
            ? `Lined up ${movedCount} icon${movedCount === 1 ? '' : 's'} nice & neat! ✨`
            : 'Icons are already lined up neatly! ✨'
      });
      return { arrangedCount: movedCount, autoArrange: false };
    }

    // Real Windows Desktop: wait briefly for Explorer to show any newly created category folders
    await delay(250);
    const icons = await getWindowsDesktopIcons(toOverlayDip);
    if (icons.length === 0) {
      return { arrangedCount: 0, autoArrange: false };
    }

    const display = screen.getPrimaryDisplay();
    const workAreaHeightPx = Math.round(display.workArea.height * display.scaleFactor);
    const targets = await computeNeatIconLayout({ icons, workAreaHeightPx });

    // Build move queue for icons that actually need repositioning
    const iconByPath = new Map(icons.map((i) => [i.filePath.toLowerCase(), i]));
    const pendingMoves = targets
      .map((target) => {
        const cur = iconByPath.get(target.filePath.toLowerCase());
        if (!cur) return null;
        const curRawX = cur.rawX ?? cur.x;
        const curRawY = cur.rawY ?? cur.y;
        if (Math.hypot(target.rawX - curRawX, target.rawY - curRawY) <= 14) {
          return null;
        }
        return {
          target,
          fileName: cur.fileName,
          fromRaw: { x: curRawX, y: curRawY },
          fromPos: { x: cur.x, y: cur.y },
          toPos: toOverlayDip({ x: target.rawX, y: target.rawY })
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);

    if (pendingMoves.length === 0) {
      sendToOverlay({
        type: 'arrange-completed',
        summaryText: 'Icons are already lined up neatly! ✨'
      });
      return { arrangedCount: 0, autoArrange: false };
    }

    // Order moves preferring empty destination slots first so icons slide cleanly without jostling
    const occupied = icons.map((i) => ({
      path: i.filePath.toLowerCase(),
      x: i.rawX ?? i.x,
      y: i.rawY ?? i.y
    }));
    const orderedMoves: typeof pendingMoves = [];
    const remaining = [...pendingMoves];
    while (remaining.length > 0) {
      let pickIdx = remaining.findIndex((m) => {
        const key = m.target.filePath.toLowerCase();
        return !occupied.some(
          (o) =>
            o.path !== key &&
            Math.hypot(o.x - m.target.rawX, o.y - m.target.rawY) < 42
        );
      });
      if (pickIdx < 0) pickIdx = 0;
      const [chosen] = remaining.splice(pickIdx, 1);
      orderedMoves.push(chosen);
      const occ = occupied.find((o) => o.path === chosen.target.filePath.toLowerCase());
      if (occ) {
        occ.x = chosen.target.rawX;
        occ.y = chosen.target.rawY;
      }
    }

    const posSession = await createDesktopPositionSession();
    let positionedTotal = 0;
    let isAutoArrange = false;

    try {
      for (let idx = 0; idx < orderedMoves.length; idx++) {
        const move = orderedMoves[idx];
        const stepId = `arr-${Date.now()}-${idx}`;
        sendToOverlay({
          type: 'arrange-step',
          arrangeStep: {
            stepId,
            fileName: move.fileName,
            filePath: move.target.filePath,
            fromPos: move.fromPos,
            toPos: move.toPos
          }
        });
        await waitForOverlayArrival(stepId, 5200);

        const stepRes = posSession
          ? await posSession.position([move.target])
          : await restoreWindowsDesktopIconPositions([move.target]);

        if (stepRes.autoArrange) {
          isAutoArrange = true;
          break;
        }
        positionedTotal += stepRes.positioned;
        await delay(80);
      }

      // Final 5ms settle pass so any swapped slots lock onto exact column coordinates
      if (!isAutoArrange) {
        const settleRes = posSession
          ? await posSession.position(targets)
          : await restoreWindowsDesktopIconPositions(targets);
        isAutoArrange = settleRes.autoArrange;
        positionedTotal = Math.max(positionedTotal, orderedMoves.length);
      }
    } finally {
      posSession?.close();
    }

    sendToOverlay({
      type: 'arrange-completed',
      summaryText: isAutoArrange
        ? 'Windows Auto-Arrange is already keeping them lined up! ✨'
        : `Lined up ${positionedTotal} icon${positionedTotal === 1 ? '' : 's'} nice & neat! ✨`
    });
    return { arrangedCount: isAutoArrange ? 0 : positionedTotal, autoArrange: isAutoArrange };
  });

  ipcMain.handle('sweepie:cancel-sweep', async () => {
    if (activeAbort) {
      activeAbort.abort();
    }
    if (arrivalWaiter) {
      arrivalWaiter.resolve();
    }
    sendToOverlay({ type: 'reset-idle' });
  });

  ipcMain.handle('sweepie:list-history', async () => {
    return listUndoSessions();
  });

  const performFullUndo = async (sessionId: string) => {
    suppressWatcherUntil = Date.now() + 7000;
    const result = await undoSession(sessionId, undefined, {
      restoreTrashFn: restoreFromWindowsRecycleBin,
      restoreIconPositionsFn: async (positions) => {
        // Wait for Windows Explorer to index all restored files back onto the Desktop,
        // retrying up to 4 times until missing === 0, then running one final settle pass
        // so any overlapping/swapped icons snap back to their exact original coordinates.
        let posRes = { positioned: 0, missing: positions.length, autoArrange: false };
        for (let attempt = 0; attempt < 4; attempt++) {
          await delay(attempt === 0 ? 900 : 950);
          posRes = await restoreWindowsDesktopIconPositions(positions);
          if (posRes.autoArrange || posRes.missing === 0) break;
        }
        if (!posRes.autoArrange && posRes.positioned > 0) {
          await delay(300);
          const settle = await restoreWindowsDesktopIconPositions(positions);
          posRes = {
            positioned: Math.max(posRes.positioned, settle.positioned),
            missing: settle.missing,
            autoArrange: settle.autoArrange
          };
        }
        return posRes;
      }
    });
    await startDesktopWatcher();
    await refreshSandboxIcons();
    return result;
  };

  ipcMain.handle('sweepie:undo-session', async (_event, sessionId: string) => {
    return performFullUndo(sessionId);
  });

  const handleUndoLastSweep = async () => {
    const sessions = await listUndoSessions();
    const target = sessions.find(
      (s) =>
        !s.undoneAt &&
        s.records.some((r) => r.status === 'moved' || r.status === 'trashed')
    );
    if (!target) {
      sendToOverlay({
        type: 'undo-completed',
        summaryText: 'Nothing left to undo! ✨'
      });
      return null;
    }

    const res = await performFullUndo(target.sessionId);
    const parts: string[] = [];
    if (res.restoredCount > 0) parts.push(`${res.restoredCount} moved`);
    if (res.restoredTrashCount > 0) parts.push(`${res.restoredTrashCount} trashed`);
    const summary =
      parts.length > 0
        ? `Undid! Restored ${parts.join(' + ')}${res.restoredIconPosCount > 0 ? ' & icon spots' : ''} ✨`
        : 'Full Undo complete! ✨';

    sendToOverlay({
      type: 'undo-completed',
      summaryText: summary
    });
    notifyPanelDesktopChanged('undo');
    return res;
  };

  ipcMain.handle('sweepie:undo-last-sweep', handleUndoLastSweep);

  const CHARACTER_CYCLE = ['mochi', 'neko', 'dexter', 'elliot', 'byte', 'clippy'];

  const switchCharacter = async (characterId: string) => {
    const current = await loadSettings();
    const updated: SweepSettings = { ...current, activeCharacterId: characterId };
    await saveSettings(updated);
    sendToOverlay({ type: 'set-character', characterId });
    sendToOverlay({ type: 'set-settings', settings: updated });
    notifyPanelSettingsChanged(updated);
  };

  ipcMain.handle('sweepie:cycle-character', async () => {
    const current = await loadSettings();
    const idx = CHARACTER_CYCLE.indexOf(current.activeCharacterId);
    const nextId = CHARACTER_CYCLE[(idx + 1) % CHARACTER_CYCLE.length];
    await switchCharacter(nextId);
    return nextId;
  });

  ipcMain.handle('sweepie:list-custom-characters', async () => {
    return loadCustomCharacterPacks();
  });

  ipcMain.handle('sweepie:open-root-folder', async () => {
    const settings = await loadSettings();
    const rootDir = await getActiveRootDir(settings);
    await shell.openPath(rootDir);
  });

  ipcMain.handle('sweepie:open-characters-folder', async () => {
    const dir = getCustomCharactersDir();
    await loadCustomCharacterPacks(dir);
    await shell.openPath(dir);
  });

  ipcMain.handle('sweepie:open-recycle-bin', async () => {
    if (process.platform === 'win32') {
      exec('explorer.exe shell:RecycleBinFolder');
    }
  });

  const toggleQuietMode = async () => {
    const current = await loadSettings();
    const updated: SweepSettings = { ...current, quietMode: !current.quietMode };
    await saveSettings(updated);
    sendToOverlay({ type: 'set-settings', settings: updated });
    notifyPanelSettingsChanged(updated);
  };

  return {
    switchCharacter,
    toggleQuietMode,
    undoLastSweep: async () => {
      await handleUndoLastSweep();
    },
    resetSandbox: handleResetSandbox,
    sendToOverlay,
    dispose: stopDesktopWatcher
  };
}
