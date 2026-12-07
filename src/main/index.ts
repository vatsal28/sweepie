import { app, Menu, Tray } from 'electron';
import { loadSettings } from '../core/config';
import { registerIpcHandlers } from './ipc';
import { createAppTray } from './tray';
import {
  createOverlayWindow,
  createPanelWindow,
  focusPanelWindow,
  type AppWindows
} from './windows';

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
    if (windows) {
      focusPanelWindow(windows.panel);
    }
  });

  app.on('activate', () => {
    if (windows) {
      focusPanelWindow(windows.panel);
    }
  });

  app.whenReady().then(async () => {
    if (process.platform === 'darwin') {
      // Provide standard macOS Cmd+Q / Cmd+W / Edit shortcuts in the top menu bar
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              {
                label: 'Quit Sweepie',
                accelerator: 'Command+Q',
                click: () => {
                  isQuittingRef.value = true;
                  app.quit();
                }
              }
            ]
          },
          {
            label: 'Edit',
            submenu: [
              { role: 'undo' },
              { role: 'redo' },
              { type: 'separator' },
              { role: 'cut' },
              { role: 'copy' },
              { role: 'paste' },
              { role: 'selectAll' }
            ]
          },
          {
            label: 'Window',
            submenu: [{ role: 'minimize' }, { role: 'close' }]
          }
        ])
      );
    } else {
      // Strip Electron's default File/Edit/View menu bar globally so frameless windows never show a white bar
      Menu.setApplicationMenu(null);
    }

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
        focusPanelWindow(panel);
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
