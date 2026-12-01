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

    // Snapshot real Windows Desktop icon positions before touching files so Full Undo can restore layout!
    let savedIconPositions: SavedIconPosition[] | undefined;
    if (settings.mode === 'real') {
      const currentIcons = await getWindowsDesktopIcons();
      if (currentIcons.length > 0) {
        savedIconPositions = currentIcons
          .filter((i) => typeof i.rawX === 'number' && typeof i.rawY === 'number')
          .map((i) => ({
            filePath: i.filePath,
            rawX: i.rawX!,
            rawY: i.rawY!
          }));
      }
    }

    const session = await executeSweepActions({
      rootDir,
      isSandbox: settings.mode === 'sandbox',
      actions: selected,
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

    if (settings.mode === 'sandbox') {
      const sandboxDir = await ensureSandboxDesktop(getSandboxDir());
      const workArea = getOverlayWorkArea();
      const rawIcons = await buildSandboxIconLayout(sandboxDir, workArea);
      const arrangedTargets = await computeNeatIconLayout({
        icons: rawIcons.map((i) => ({ ...i, spacingX: 104, spacingY: 108 })),
        workAreaHeightPx: workArea.height
      });
      const arrangedPoints: DesktopIconPoint[] = arrangedTargets.map((t) => ({
        filePath: t.filePath,
        fileName: path.basename(t.filePath),
        x: Math.min(workArea.width - 120, Math.max(40, t.rawX)),
        y: Math.max(48, t.rawY),
        width: 76,
        height: 80
      }));
      sendToOverlay({ type: 'set-sandbox-icons', sandboxIcons: arrangedPoints });
      sendToOverlay({
        type: 'arrange-completed',
        summaryText: `Lined up ${arrangedPoints.length} icons nice & neat! ✨`
      });
      return { arrangedCount: arrangedPoints.length, autoArrange: false };
    }

    // Real Windows Desktop: wait briefly for Explorer to show any newly created category folders
    await delay(250);
    const icons = await getWindowsDesktopIcons();
    if (icons.length === 0) {
      return { arrangedCount: 0, autoArrange: false };
    }

    const display = screen.getPrimaryDisplay();
    const workAreaHeightPx = Math.round(display.workArea.height * display.scaleFactor);
    const targets = await computeNeatIconLayout({ icons, workAreaHeightPx });
    const res = await restoreWindowsDesktopIconPositions(targets);

    sendToOverlay({
      type: 'arrange-completed',
      summaryText: res.autoArrange
        ? 'Windows Auto-Arrange is already keeping them lined up! ✨'
        : `Lined up ${res.positioned} icon${res.positioned === 1 ? '' : 's'} nice & neat! ✨`
    });
    return { arrangedCount: res.positioned, autoArrange: res.autoArrange };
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

  ipcMain.handle('sweepie:undo-session', async (_event, sessionId: string) => {
    suppressWatcherUntil = Date.now() + 4500;
    const result = await undoSession(sessionId, undefined, {
      restoreTrashFn: restoreFromWindowsRecycleBin,
      restoreIconPositionsFn: async (positions) => {
        // Wait briefly for Windows Explorer to register restored files back on the Desktop
        await delay(950);
        let posRes = await restoreWindowsDesktopIconPositions(positions);
        if (posRes.missing > 0 && !posRes.autoArrange) {
          await delay(1100);
          const retryRes = await restoreWindowsDesktopIconPositions(positions);
          posRes = {
            positioned: Math.max(posRes.positioned, retryRes.positioned),
            missing: retryRes.missing,
            autoArrange: retryRes.autoArrange
          };
        }
        return posRes;
      }
    });
    await startDesktopWatcher();
    await refreshSandboxIcons();
    return result;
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

  const switchCharacter = async (characterId: string) => {
    const current = await loadSettings();
    const updated: SweepSettings = { ...current, activeCharacterId: characterId };
    await saveSettings(updated);
    sendToOverlay({ type: 'set-character', characterId });
    sendToOverlay({ type: 'set-settings', settings: updated });
  };

  const toggleQuietMode = async () => {
    const current = await loadSettings();
    const updated: SweepSettings = { ...current, quietMode: !current.quietMode };
    await saveSettings(updated);
    sendToOverlay({ type: 'set-settings', settings: updated });
  };

  return {
    switchCharacter,
    toggleQuietMode,
    resetSandbox: handleResetSandbox,
    sendToOverlay,
    dispose: stopDesktopWatcher
  };
}
