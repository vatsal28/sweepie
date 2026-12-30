import { app, ipcMain, type Tray } from 'electron';
import path from 'node:path';
import { loadSettings } from '../core/config';
import { registerAccessHandlers } from './access';
import { registerIpcHandlers } from './ipc';
import { buildSweepieMenu, installApplicationMenu, type MenuActions } from './menus';
import { registerNativeAssets } from './nativeAssets';
import { createAppTray } from './tray';
import {
  createOverlayWindow,
  createPanelWindow,
  focusPanelWindow,
  type AppWindows
} from './windows';

// Otherwise menus say "About sweepie" when running from source
app.setName('Sweepie');
// Matches the installer's shortcut, so a pinned Sweepie and a running one share a taskbar button
if (app.isPackaged) app.setAppUserModelId('com.sweepie.desktop');

const isQuittingRef = { value: false };
let tray: Tray | null = null;
let windows: AppWindows | null = null;
let disposeIpc: (() => void) | null = null;

// Single-instance lock so opening Sweepie again focuses the existing app
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  const focusPanel = () => {
    if (windows) focusPanelWindow(windows.panel);
  };
  app.on('second-instance', focusPanel);
  app.on('activate', focusPanel);

  app.whenReady().then(async () => {
    if (process.platform === 'darwin' && !app.isPackaged) {
      app.dock?.setIcon(path.join(__dirname, '../../build/icon.png'));
    }

    const initialSettings = await loadSettings();
    const overlay = createOverlayWindow();
    const panel = createPanelWindow(
      isQuittingRef,
      !initialSettings.onboardingDone || !initialSettings.startHiddenToCompanion
    );
    windows = { overlay, panel };

    const controller = registerIpcHandlers(windows);
    disposeIpc = controller.dispose;
    registerNativeAssets([overlay, panel]);
    registerAccessHandlers();

    const showView = (view: string) => {
      focusPanel();
      panel.webContents.send('sweepie:show-view', view);
    };

    const actions: MenuActions = {
      sweep: () => controller.sendToOverlay({ type: 'trigger-quick-sweep' }),
      undoLastSweep: () => void controller.undoLastSweep(),
      openPanel: focusPanel,
      openSettings: () => showView('settings'),
      openWelcome: () => showView('welcome'),
      callCompanion: () => controller.sendToOverlay({ type: 'summon' }),
      releaseDustBunny: () => controller.sendToOverlay({ type: 'spawn-dust-bunny' }),
      toggleQuietMode: () => void controller.toggleQuietMode(),
      switchCharacter: (id) => void controller.switchCharacter(id),
      resetPractice: () => void controller.resetSandbox(),
      quit: () => {
        isQuittingRef.value = true;
        app.quit();
      }
    };
    const buildMenu = async () => buildSweepieMenu(await loadSettings(), actions);

    installApplicationMenu(actions);
    // Without a menu bar there is nothing else to listen for this shortcut
    panel.webContents.on('before-input-event', (event, input) => {
      if (process.platform === 'darwin' || !input.control || input.key !== ',') return;
      if (input.type === 'keyDown') actions.openSettings();
      event.preventDefault();
    });
    tray = createAppTray(buildMenu, focusPanel);
    ipcMain.on('sweepie:show-companion-menu', () => {
      void buildMenu().then((menu) => menu.popup({ window: overlay }));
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
