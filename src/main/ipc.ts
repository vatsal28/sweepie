import { app, ipcMain, screen, shell } from 'electron';
import { exec } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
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
  addPracticeArrival,
  buildSandboxIconLayout,
  ensureSandboxDesktop,
  resetSandboxDesktop
} from '../core/sandbox';
import { matchesIgnorePattern, scanDesktop } from '../core/scanner';
import { isTemporaryDownloadFile, planSortTarget } from '../core/sorter';
import { listUndoSessions, undoSession } from '../core/undoJournal';
import type {
  DesktopChangeEvent,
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
  getDesktopIcons,
  restoreDesktopIconPositions,
  restoreFromSystemTrash,
  trashDesktopItem
} from '../platform/desktopBridge';
import { explainReadError } from './access';
import { DesktopWorkQueue } from './desktopWorkQueue';
import { startReminders } from './reminders';
import { focusPanelWindow, type AppWindows } from './windows';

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
  const desktopWork = new DesktopWorkQueue();
  let arrivalWaiter: { actionId: string; resolve: () => void } | null = null;
  let desktopWatcher: fsSync.FSWatcher | null = null;
  let knownFiles = new Set<string>();
  /** The folder `knownFiles` describes. */
  let watchedDir = '';
  let watcherStarts = 0;
  let suppressWatcherUntil = 0;
  const pendingWatchTimers = new Map<string, NodeJS.Timeout>();
  const autoSortQueue: string[] = [];
  let isAutoSorting = false;

  const sendToOverlay = (cmd: OverlayCommand) => {
    if (!windows.overlay.isDestroyed()) {
      windows.overlay.webContents.send('sweepie:overlay-command', cmd);
    }
  };

  const reminders = startReminders({ sendToOverlay, isBusy: () => desktopWork.busy });
  void loadSettings().then(reminders.useSettings);

  /** Everything outside the main window that follows the settings. */
  const applySettings = (settings: SweepSettings) => {
    sendToOverlay({ type: 'set-settings', settings });
    reminders.useSettings(settings);
  };

  const sendProgress = (ev: SweepProgressEvent) => {
    if (!windows.panel.isDestroyed()) {
      windows.panel.webContents.send('sweepie:sweep-progress', ev);
    }
  };

  const notifyPanelDesktopChanged = (event: DesktopChangeEvent) => {
    if (!windows.panel.isDestroyed()) {
      windows.panel.webContents.send('sweepie:desktop-changed', event);
    }
  };

  const notifyPanelSettingsChanged = (settings: SweepSettings) => {
    if (!windows.panel.isDestroyed()) {
      windows.panel.webContents.send('sweepie:settings-changed', settings);
    }
  };

  const getActiveRootDir = async (settings: SweepSettings): Promise<string> => {
    if (settings.mode === 'sandbox') {
      return ensureSandboxDesktop(getSandboxDir(), process.platform);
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
    const sandboxDir = await ensureSandboxDesktop(getSandboxDir(), process.platform);
    const icons = await buildSandboxIconLayout(sandboxDir, getOverlayWorkArea());
    sendToOverlay({ type: 'set-sandbox-icons', sandboxIcons: icons });
    return icons;
  };

  const toOverlayDip = (pt: { x: number; y: number }): { x: number; y: number } => {
    const origin = screen.getPrimaryDisplay().workArea;
    if (process.platform === 'darwin') {
      // Finder desktopPosition() already returns global logical screen points (DIPs)
      return { x: Math.round(pt.x - origin.x), y: Math.round(pt.y - origin.y) };
    }
    try {
      const dip = screen.screenToDipPoint(pt);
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

  const queryRealIconPos = async (filePath: string): Promise<{ x: number; y: number } | undefined> => {
    const icons = await getDesktopIcons(toOverlayDip);
    const targetLower = path.resolve(filePath).toLowerCase();
    const match = icons.find((i) => path.resolve(i.filePath).toLowerCase() === targetLower);
    return match ? { x: match.x, y: match.y } : undefined;
  };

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

  const requestStop = () => {
    desktopWork.stopAll();
    arrivalWaiter?.resolve();
  };

  const waitUntilFileStable = async (fullPath: string): Promise<fsSync.Stats | null> => {
    let prevSize = -1;
    let prevMtime = -1;
    for (let attempt = 0; attempt < 16; attempt++) {
      try {
        const st = await fs.lstat(fullPath);
        if (st.isSymbolicLink() || st.isDirectory()) return null;
        if (attempt > 0 && st.size === prevSize && st.mtimeMs === prevMtime) {
          return st;
        }
        prevSize = st.size;
        prevMtime = st.mtimeMs;
      } catch {
        return null;
      }
      await delay(attempt === 0 ? 750 : 650);
    }
    try {
      const finalSt = await fs.lstat(fullPath);
      return finalSt.isSymbolicLink() || finalSt.isDirectory() ? null : finalSt;
    } catch {
      return null;
    }
  };

  /** Frees the companion and dashboard after a sweep that died part-way, then passes the error on. */
  const reportFailedSweep = async (err: unknown): Promise<never> => {
    await startDesktopWatcher();
    sendToOverlay({ type: 'reset-idle', summaryText: (err as Error).message });
    sendProgress({ phase: 'cancelled', currentIndex: 0, total: 0 });
    throw err;
  };

  const drainAutoSortQueue = async () => {
    if (isAutoSorting) return;
    isAutoSorting = true;
    try {
      while (autoSortQueue.length > 0) {
        await desktopWork.runWhenIdle(sortQueuedFiles);
      }
    } catch {
      // Already reported by reportFailedSweep
    } finally {
      isAutoSorting = false;
    }
  };

  const sortQueuedFiles = async (signal: AbortSignal): Promise<void> => {
    const currentSettings = await loadSettings();
    if (
      !currentSettings.autoSortNewFiles ||
      !currentSettings.clutterWatchdog ||
      currentSettings.quietMode
    ) {
      autoSortQueue.length = 0;
      return;
    }

    await sortNewFiles(autoSortQueue.splice(0, autoSortQueue.length), currentSettings, signal);
  };

  /** Puts files that have just arrived into folders, and returns the ones it moved. */
  const sortNewFiles = async (
    batchPaths: string[],
    currentSettings: SweepSettings,
    signal: AbortSignal
  ): Promise<SweepAction[]> => {
    const rootDir = await getActiveRootDir(currentSettings);
    const reservedTargets = new Set<string>();
    const actions: SweepAction[] = [];

    // Brief pause so macOS Finder / Windows Explorer registers newly dropped icons
    await delay(350);

    const liveIcons =
      currentSettings.mode === 'sandbox'
        ? await refreshSandboxIcons()
        : await getDesktopIcons(toOverlayDip);
    const byFullPath = new Map(
      liveIcons.map((i) => [path.resolve(i.filePath).toLowerCase(), i])
    );
    const byName = new Map(liveIcons.map((i) => [i.fileName.toLowerCase(), i]));

    for (const filePath of batchPaths) {
      const fileName = path.basename(filePath);
      if (
        PROTECTED_NAMES.has(fileName.toLowerCase()) ||
        isTemporaryDownloadFile(fileName) ||
        matchesIgnorePattern(fileName, currentSettings.ignorePatterns)
      ) {
        continue;
      }
      let st: fsSync.Stats;
      try {
        st = await fs.lstat(filePath);
        if (st.isSymbolicLink() || st.isDirectory()) continue;
      } catch {
        continue;
      }

      const planned = planSortTarget(
        {
          fullPath: filePath,
          name: fileName,
          isDirectory: false,
          sizeBytes: st.size,
          mtimeMs: st.mtimeMs,
          birthtimeMs: st.birthtimeMs
        },
        rootDir,
        currentSettings,
        reservedTargets
      );
      if (!planned) continue;

      const iconMatch =
        byFullPath.get(path.resolve(filePath).toLowerCase()) ??
        byName.get(fileName.toLowerCase());

      actions.push({
        id: `auto-${crypto.randomBytes(4).toString('hex')}`,
        kind: 'sort',
        sourcePath: filePath,
        fileName,
        isDirectory: false,
        targetPath: planned.targetPath,
        category: planned.category,
        reason: planned.isFallback
          ? `Auto-sorted unsure file into "${planned.category}"`
          : `Auto-sorted into "${planned.category}"`,
        sizeBytes: st.size,
        selected: true,
        iconPos: iconMatch ? { x: iconMatch.x, y: iconMatch.y } : undefined
      });
    }

    if (actions.length === 0) return [];

    const sweepPauseMs = getSweepPauseMs(currentSettings.animationSpeed);
    suppressWatcherUntil = Date.now() + 4000;

    const session = await executeSweepActions({
      rootDir,
      isSandbox: currentSettings.mode === 'sandbox',
      actions,
      signal,
      trashFn: async (filePath) => {
        return trashDesktopItem(filePath, (targetPath) => shell.trashItem(targetPath));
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
    }).catch(reportFailedSweep);

    const wasCancelled = signal.aborted;
    suppressWatcherUntil = Date.now() + 2500;

    // Update knownFiles so our own folder creation & file moves don't re-trigger
    try {
      const fresh = await fs.readdir(rootDir);
      if (watchedDir === rootDir) knownFiles = new Set(fresh.map((n) => n.toLowerCase()));
    } catch {
      // ignore
    }

    if (currentSettings.mode === 'sandbox') {
      await refreshSandboxIcons();
    }
    const movedRecords = session.records.filter((r) => r.status === 'moved');
    notifyPanelDesktopChanged({ reason: 'auto-sort', movedCount: movedRecords.length });

    if (wasCancelled) {
      sendToOverlay({ type: 'reset-idle' });
    } else if (movedRecords.length > 0) {
      const singleAction = actions.length === 1 ? actions[0] : null;
      const summary = singleAction
        ? `Put “${singleAction.fileName}” in ${singleAction.category}.`
        : `Put away ${movedRecords.length} new file${movedRecords.length === 1 ? '' : 's'}.`;
      sendToOverlay({
        type: 'sweep-finished',
        promptArrange: false,
        summaryText: summary
      });
      sendProgress({
        phase: 'finished',
        currentIndex: actions.length,
        total: actions.length,
        session
      });
    }
    return actions.filter((a) => movedRecords.some((r) => r.actionId === a.id));
  };

  /**
   * Shows what automatic sorting looks like by saving a practice file and putting it away, whether
   * or not the setting is on. Resolves to the folder it went into, or null if it was stopped.
   */
  const demonstrateNewFile = async (signal: AbortSignal): Promise<string | null> => {
    const settings = await loadSettings();
    if (settings.mode !== 'sandbox') throw new Error('This only works with the practice files.');

    suppressWatcherUntil = Date.now() + 4000;
    const filePath = await addPracticeArrival(await getActiveRootDir(settings), process.platform);
    const fileName = path.basename(filePath);
    knownFiles.add(fileName.toLowerCase());
    await refreshSandboxIcons();
    notifyPanelDesktopChanged({ reason: 'new-file', fileName, filePath });

    await delay(1600); // Long enough to notice it before it goes
    if (signal.aborted) return null;
    const [moved] = await sortNewFiles([filePath], settings, signal);
    return moved?.category ?? null;
  };

  ipcMain.handle('sweepie:demonstrate-new-file', () => desktopWork.run(demonstrateNewFile));

  const stopDesktopWatcher = () => {
    for (const timer of pendingWatchTimers.values()) {
      clearTimeout(timer);
    }
    pendingWatchTimers.clear();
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
    const start = ++watcherStarts;
    const settings = await loadSettings();
    const rootDir = await getActiveRootDir(settings);
    const initial = await fs.readdir(rootDir).catch(() => [] as string[]);

    // Switching desktops while a sweep ends starts this twice. Mixing up the two folders would make
    // files that have always been on the Desktop look new, and automatic sorting would move them.
    if (start !== watcherStarts) return;
    watchedDir = rootDir;
    knownFiles = new Set(initial.map((n) => n.toLowerCase()));

    try {
      desktopWatcher = fsSync.watch(rootDir, { persistent: false }, (_eventType, rawName) => {
        if (!rawName) return;
        const fileName = rawName.toString();
        const lower = fileName.toLowerCase();
        if (PROTECTED_NAMES.has(lower) || isTemporaryDownloadFile(fileName)) return;
        if (Date.now() < suppressWatcherUntil) return;

        // Per-file debounce so simultaneous downloads never overwrite each other
        const existingTimer = pendingWatchTimers.get(lower);
        if (existingTimer) clearTimeout(existingTimer);

        const timer = setTimeout(() => {
          pendingWatchTimers.delete(lower);
          void (async () => {
            const currentSettings = await loadSettings();
            if (
              !currentSettings.clutterWatchdog ||
              currentSettings.quietMode ||
              Date.now() < suppressWatcherUntil
            ) {
              return;
            }

            const fullPath = path.join(rootDir, fileName);
            const key = lower;
            if (knownFiles.has(key)) return;

            // Wait until downloads / file copies finish writing bytes cleanly
            const stableStat = await waitUntilFileStable(fullPath);
            if (watchedDir !== rootDir) return;
            if (!stableStat) {
              knownFiles.delete(key);
              return;
            }
            if (knownFiles.has(key)) return;
            knownFiles.add(key);

            if (matchesIgnorePattern(fileName, currentSettings.ignorePatterns)) {
              return;
            }

            // Auto-detect rule & animate character sorting new downloaded/dropped files!
            if (currentSettings.autoSortNewFiles) {
              const planned = planSortTarget(
                {
                  fullPath,
                  name: fileName,
                  isDirectory: false,
                  sizeBytes: stableStat.size,
                  mtimeMs: stableStat.mtimeMs,
                  birthtimeMs: stableStat.birthtimeMs
                },
                rootDir,
                currentSettings,
                new Set()
              );

              if (planned) {
                if (!autoSortQueue.includes(fullPath)) {
                  autoSortQueue.push(fullPath);
                }
                void drainAutoSortQueue();
                return;
              }
            }

            // Fallback gentle watchdog reaction when auto-sort is off or file is a protected shortcut
            if (desktopWork.busy) return;
            let iconPos: { x: number; y: number } | undefined;
            if (currentSettings.mode === 'sandbox') {
              const icons = await refreshSandboxIcons();
              const found = icons.find((i) => i.fileName.toLowerCase() === key);
              if (found) iconPos = { x: found.x, y: found.y };
            } else {
              iconPos = await queryRealIconPos(fullPath);
            }

            notifyPanelDesktopChanged({ reason: 'new-file', fileName, filePath: fullPath });
            sendToOverlay({
              type: 'clutter-spotted',
              spottedFile: { fileName, filePath: fullPath, iconPos }
            });
          })();
        }, 700);
        pendingWatchTimers.set(lower, timer);
      });
    } catch {
      // Gracefully skip watching if directory is unavailable
    }
  };

  void startDesktopWatcher();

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
    focusPanelWindow(windows.panel);
  });

  ipcMain.on('sweepie:open-panel-if-hidden', () => {
    if (!windows.panel.isDestroyed()) {
      if (!windows.panel.isVisible() || windows.panel.isMinimized()) {
        focusPanelWindow(windows.panel);
      }
    }
  });

  /** Next to the main window, so the companion doesn't stand on what you're reading. */
  const getSpotBesidePanel = (): { x: number; y: number } | undefined => {
    const area = screen.getPrimaryDisplay().workArea;
    const panel = windows.panel.getBounds();
    const y = panel.y - area.y + Math.round(panel.height / 2) - 60;
    const leftOfPanel = panel.x - area.x - 170;
    if (leftOfPanel >= 80) return { x: leftOfPanel, y };
    const rightOfPanel = panel.x - area.x + panel.width + 50;
    return rightOfPanel <= area.width - 220 ? { x: rightOfPanel, y } : undefined;
  };

  ipcMain.on('sweepie:summon-companion', () => {
    sendToOverlay({ type: 'summon', summonPos: getSpotBesidePanel() });
  });

  ipcMain.on('sweepie:companion-petted', (_event, tickled: boolean) => {
    if (!windows.panel.isDestroyed()) {
      windows.panel.webContents.send('sweepie:companion-petted', tickled);
    }
  });

  ipcMain.handle('sweepie:get-settings', async () => {
    return loadSettings();
  });

  ipcMain.handle('sweepie:save-settings', async (_event, next: SweepSettings) => {
    const prev = await loadSettings();
    const saved = await saveSettings(next);
    applySettings(saved);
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
    await resetSandboxDesktop(getSandboxDir(), Date.now(), process.platform);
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
      iconPoints = await getDesktopIcons(toOverlayDip);
    }

    return scanDesktop({
      rootDir,
      isSandbox: settings.mode === 'sandbox',
      settings,
      iconPoints
    }).catch((err) => {
      throw explainReadError(err);
    });
  });

  ipcMain.handle('sweepie:execute-sweep', (_event, actions: SweepAction[]) => {
    requestStop();
    return desktopWork.run((signal) => runSweep(actions, signal));
  });

  const runSweep = async (actions: SweepAction[], signal: AbortSignal) => {
    const settings = await loadSettings();
    const rootDir = await getActiveRootDir(settings);
    const selected: SweepAction[] = [];
    for (const a of actions) {
      if (a.selected) {
        selected.push(a);
      } else if (
        settings.sortUncheckedTrashSuggestions &&
        a.kind === 'trash-suggestion' &&
        !a.isDirectory &&
        a.targetPath &&
        a.category
      ) {
        // User chose not to trash this file (e.g. large .mp4 or old .dmg) -> sort it into its folder instead of leaving it loose!
        selected.push({
          ...a,
          kind: 'sort',
          selected: true,
          reason: `Kept & sorted into "${a.category}" folder`
        });
      }
    }

    sendProgress({
      phase: 'starting',
      currentIndex: 0,
      total: selected.length
    });

    const sweepPauseMs = getSweepPauseMs(settings.animationSpeed);

    // Snapshot real Desktop icon positions before touching files so Full Undo can restore layout,
    // and refresh every action's live iconPos in exact Electron Overlay DIP coordinates!
    let savedIconPositions: SavedIconPosition[] | undefined;
    let actionsWithLivePos = selected;
    if (settings.mode === 'real') {
      const currentIcons = await getDesktopIcons(toOverlayDip);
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
        return trashDesktopItem(filePath, (targetPath) => shell.trashItem(targetPath));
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
    }).catch(reportFailedSweep);

    const wasCancelled = signal.aborted;
    suppressWatcherUntil = Date.now() + 2000;
    await startDesktopWatcher();

    if (settings.mode === 'sandbox') {
      await refreshSandboxIcons();
    }

    const successCount = session.records.filter((r) => r.status !== 'failed').length;
    const failedCount = session.records.length - successCount;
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
          failedCount > 0
            ? `${successCount} put away. ${failedCount} couldn’t be moved.`
            : successCount > 0
              ? `Done. ${successCount} item${successCount === 1 ? '' : 's'} put away.`
              : 'Nothing needed moving.'
      });
      sendProgress({
        phase: 'finished',
        currentIndex: selected.length,
        total: selected.length,
        session
      });
    }

    return session;
  };

  ipcMain.on('sweepie:dismiss-arrange-prompt', () => {
    sendToOverlay({ type: 'dismiss-arrange-prompt' });
  });

  ipcMain.handle('sweepie:arrange-desktop-icons', async () => {
    sendToOverlay({ type: 'dismiss-arrange-prompt' });
    const settings = await loadSettings();

    if (settings.mode === 'sandbox') {
      const sandboxDir = await ensureSandboxDesktop(getSandboxDir(), process.platform);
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
            ? `Lined up ${movedCount} icon${movedCount === 1 ? '' : 's'}.`
            : 'Your icons are already lined up.'
      });
      return { arrangedCount: movedCount, autoArrange: false };
    }

    // Real Desktop: wait briefly for Finder/Explorer to show any newly created category folders
    await delay(250);
    const icons = await getDesktopIcons(toOverlayDip);
    if (icons.length === 0) {
      sendToOverlay({
        type: 'arrange-completed',
        summaryText:
          process.platform === 'darwin'
            ? 'To line up icons, let Sweepie control Finder in System Settings > Privacy & Security > Automation.'
            : 'Sweepie can’t read your icon positions.'
      });
      return { arrangedCount: 0, autoArrange: false };
    }

    const display = screen.getPrimaryDisplay();
    const isMac = process.platform === 'darwin';
    const workAreaHeightPx = isMac
      ? display.workArea.height
      : Math.round(display.workArea.height * display.scaleFactor);
    const targets = await computeNeatIconLayout({
      icons,
      workAreaHeightPx,
      ...(isMac
        ? {
            defaultOriginX: display.workArea.x + 72,
            defaultOriginY: display.workArea.y + 42,
            minOriginX: display.workArea.x + 56,
            minOriginY: display.workArea.y + 36
          }
        : {})
    });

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
        summaryText: 'Your icons are already lined up.'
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
          : await restoreDesktopIconPositions([move.target]);

        if (stepRes.autoArrange) {
          isAutoArrange = true;
          break;
        }
        positionedTotal += stepRes.positioned;
        await delay(80);
      }

      // Final settle pass so any swapped slots lock onto exact column coordinates
      if (!isAutoArrange) {
        const settleRes = posSession
          ? await posSession.position(targets)
          : await restoreDesktopIconPositions(targets);
        isAutoArrange = settleRes.autoArrange;
        positionedTotal = Math.max(positionedTotal, orderedMoves.length);
      }
    } finally {
      posSession?.close();
    }

    sendToOverlay({
      type: 'arrange-completed',
      summaryText: isAutoArrange
        ? process.platform === 'darwin'
          ? 'Finder is already sorting your icons.'
          : 'Windows is already arranging your icons.'
        : `Lined up ${positionedTotal} icon${positionedTotal === 1 ? '' : 's'}.`
    });
    return { arrangedCount: isAutoArrange ? 0 : positionedTotal, autoArrange: isAutoArrange };
  });

  ipcMain.handle('sweepie:cancel-sweep', async () => {
    requestStop();
    sendToOverlay({ type: 'reset-idle' });
  });

  ipcMain.handle('sweepie:list-history', async () => {
    return listUndoSessions();
  });

  /** A running sweep is already in the Undo journal, so it has to stop before anything is undone. */
  const stopThenRun = <T>(undo: () => Promise<T>): Promise<T> => {
    requestStop();
    return desktopWork.run(undo);
  };

  const performFullUndo = async (sessionId: string) => {
    suppressWatcherUntil = Date.now() + 7000;
    sendToOverlay({ type: 'dismiss-arrange-prompt' });
    const result = await undoSession(sessionId, undefined, {
      restoreTrashFn: restoreFromSystemTrash,
      restoreIconPositionsFn: async (positions) => {
        // Wait for Finder / Explorer to index all restored files back onto the Desktop,
        // retrying up to 4 times until missing === 0, then running one final settle pass
        // so any overlapping/swapped icons snap back to their exact original coordinates.
        let posRes = { positioned: 0, missing: positions.length, autoArrange: false };
        const initialWait = process.platform === 'darwin' ? 500 : 900;
        const retryWait = process.platform === 'darwin' ? 650 : 950;
        for (let attempt = 0; attempt < 4; attempt++) {
          await delay(attempt === 0 ? initialWait : retryWait);
          posRes = await restoreDesktopIconPositions(positions);
          if (posRes.autoArrange || posRes.missing === 0) break;
        }
        if (!posRes.autoArrange && posRes.positioned > 0) {
          await delay(300);
          const settle = await restoreDesktopIconPositions(positions);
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

  ipcMain.handle('sweepie:undo-session', (_event, sessionId: string) =>
    stopThenRun(() => performFullUndo(sessionId))
  );

  const undoLastSweep = async () => {
    const sessions = await listUndoSessions();
    const target = sessions.find(
      (s) =>
        !s.undoneAt &&
        s.records.some((r) => r.status === 'moved' || r.status === 'trashed')
    );
    if (!target) {
      sendToOverlay({
        type: 'undo-completed',
        summaryText: 'Nothing to undo.'
      });
      return null;
    }

    const res = await performFullUndo(target.sessionId);
    const trashName = process.platform === 'darwin' ? 'Trash' : 'Recycle Bin';
    const files = (count: number) => `${count} file${count === 1 ? '' : 's'}`;
    const outcome: string[] = [];
    if (res.restoredCount > 0) outcome.push(`${files(res.restoredCount)} moved back.`);
    if (res.restoredTrashCount > 0) {
      outcome.push(`${files(res.restoredTrashCount)} back from the ${trashName}.`);
    }
    if (res.trashedNoteCount > 0) {
      outcome.push(`${files(res.trashedNoteCount)} may still be in the ${trashName}.`);
    }
    if (res.errors.length > 0) {
      outcome.push(`${files(res.errors.length)} couldn’t be put back.`);
    }

    sendToOverlay({
      type: 'undo-completed',
      success: res.trashedNoteCount === 0 && res.errors.length === 0,
      summaryText: outcome.join(' ') || 'Undone.'
    });
    notifyPanelDesktopChanged({ reason: 'undo' });
    return res;
  };

  const handleUndoLastSweep = () => stopThenRun(undoLastSweep);

  ipcMain.handle('sweepie:undo-last-sweep', handleUndoLastSweep);

  const switchCharacter = async (characterId: string) => {
    const current = await loadSettings();
    const updated: SweepSettings = { ...current, activeCharacterId: characterId };
    await saveSettings(updated);
    sendToOverlay({ type: 'set-character', characterId });
    applySettings(updated);
    notifyPanelSettingsChanged(updated);
  };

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
    if (process.platform === 'darwin') {
      await shell.openPath(path.join(os.homedir(), '.Trash'));
    } else if (process.platform === 'win32') {
      exec('explorer.exe shell:RecycleBinFolder');
    }
  });

  const toggleQuietMode = async () => {
    const current = await loadSettings();
    const updated: SweepSettings = { ...current, quietMode: !current.quietMode };
    await saveSettings(updated);
    applySettings(updated);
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
    dispose: () => {
      stopDesktopWatcher();
      reminders.dispose();
    }
  };
}
