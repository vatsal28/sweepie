import { app, Menu, Tray } from 'electron';
import { loadSettings } from '../core/config';
import { registerIpcHandlers } from './ipc';
import { createAppTray } from './tray';
import { createOverlayWindow, createPanelWindow, type AppWindows } from './windows';

const isQuittingRef = { value: false };
let tray: Tray | null = null;
let windows: AppWindows | null = null;
let disposeIpc: (() => void) | null = null;

// Single-instance lock so opening Sweepie again focuses the existing app
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (windows && !windows.panel.isDestroyed()) {
      windows.panel.show();
      windows.panel.focus();
    }
  });

  app.whenReady().then(async () => {
    // Strip Electron's default File/Edit/View menu bar globally so frameless windows never show a white bar
    Menu.setApplicationMenu(null);
    const initialSettings = await loadSettings();
    const overlay = createOverlayWindow();
    const panel = createPanelWindow(
      isQuittingRef,
      !initialSettings.startHiddenToCompanion
    );
    windows = { overlay, panel };

    const controller = registerIpcHandlers(windows);
    disposeIpc = controller.dispose;

    tray = createAppTray({
      onQuickSweep: () => {
        controller.sendToOverlay({ type: 'trigger-quick-sweep' });
      },
      onUndoLastSweep: () => {
        void controller.undoLastSweep();
      },
      onOpenPanel: () => {
        if (!panel.isDestroyed()) {
          if (panel.isMinimized()) panel.restore();
          panel.show();
          panel.focus();
        }
      },
      onSummon: () => {
        controller.sendToOverlay({ type: 'summon' });
      },
      onSpawnDustBunny: () => {
        controller.sendToOverlay({ type: 'spawn-dust-bunny' });
      },
      onToggleQuietMode: () => {
        void controller.toggleQuietMode();
      },
      onSwitchCharacter: (id) => {
        void controller.switchCharacter(id);
      },
      onResetSandbox: () => {
        void controller.resetSandbox();
      },
      onQuit: () => {
        isQuittingRef.value = true;
        app.quit();
      }
    });
  });

  app.on('before-quit', () => {
    isQuittingRef.value = true;
    disposeIpc?.();
    tray?.destroy();
  });

  app.on('window-all-closed', () => {
    if (isQuittingRef.value) {
      app.quit();
    }
  });
}
