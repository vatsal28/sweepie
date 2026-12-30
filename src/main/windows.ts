import { app, BrowserWindow, nativeTheme, screen } from 'electron';
import path from 'node:path';

export interface AppWindows {
  overlay: BrowserWindow;
  panel: BrowserWindow;
}

const isMac = process.platform === 'darwin';

function getPreloadPath(): string {
  return path.join(__dirname, '../preload/index.js');
}

function loadRoute(win: BrowserWindow, hashRoute: string): void {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void win.loadURL(`${devUrl}/#${hashRoute}`);
  } else {
    void win.loadFile(path.join(__dirname, '../../dist/index.html'), {
      hash: hashRoute
    });
  }
}

export function focusPanelWindow(panel: BrowserWindow): void {
  if (panel.isDestroyed()) return;
  if (panel.isMinimized()) panel.restore();
  panel.show();
  if (isMac) {
    app.focus({ steal: true });
    panel.focus();
  } else {
    panel.setAlwaysOnTop(true);
    panel.focus();
    panel.setAlwaysOnTop(false);
  }
}

export function createOverlayWindow(): BrowserWindow {
  const { workArea } = screen.getPrimaryDisplay();

  const overlay = new BrowserWindow({
    x: workArea.x,
    y: workArea.y,
    width: workArea.width,
    height: workArea.height,
    transparent: true,
    frame: false,
    thickFrame: false,
    roundedCorners: false,
    autoHideMenuBar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    ...(isMac ? { type: 'panel' as const } : {}),
    backgroundColor: '#00000000',
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  const applyClipShape = () => {
    if (overlay.isDestroyed()) return;
    const area = screen.getPrimaryDisplay().workArea;
    overlay.setBounds(area);
    if (process.platform === 'win32') {
      // Native Win32 region clipping prevents Windows 11 DWM from painting an inactive white top bar
      overlay.setShape([{ x: 0, y: 0, width: area.width, height: area.height }]);
    }
  };

  if (!isMac) {
    overlay.removeMenu();
    overlay.setMenuBarVisibility(false);
  }
  overlay.setAlwaysOnTop(true, 'floating');
  // Not over full-screen apps: besides covering films and calls, that flag makes macOS treat Sweepie
  // as an accessory app, which takes away its Dock icon and menu bar.
  overlay.setVisibleOnAllWorkspaces(true);
  overlay.setIgnoreMouseEvents(true, { forward: true });

  overlay.once('ready-to-show', applyClipShape);
  overlay.on('show', applyClipShape);
  if (!isMac) {
    overlay.on('blur', applyClipShape);
  }
  screen.on('display-metrics-changed', applyClipShape);
  screen.on('display-added', applyClipShape);
  screen.on('display-removed', applyClipShape);

  loadRoute(overlay, '/overlay');
  return overlay;
}

export function createPanelWindow(
  isQuittingRef: { value: boolean },
  showOnStartup = false
): BrowserWindow {
  const { workArea } = screen.getPrimaryDisplay();
  const width = 760;
  const height = 580;

  const panel = new BrowserWindow({
    x: Math.max(workArea.x + 24, workArea.x + workArea.width - width - 36),
    y: Math.max(workArea.y + 24, workArea.y + Math.floor((workArea.height - height) / 2)),
    width,
    height,
    minWidth: 660,
    minHeight: 440,
    title: 'Sweepie',
    autoHideMenuBar: true,
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 20, y: 19 },
          vibrancy: 'sidebar' as const
        }
      : { backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#ffffff' }),
    show: false,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (showOnStartup) {
    panel.once('ready-to-show', () => {
      focusPanelWindow(panel);
    });
  }

  // Hide to system tray / menu bar when user closes the dashboard window
  panel.on('close', (event) => {
    if (!isQuittingRef.value) {
      event.preventDefault();
      panel.hide();
    }
  });

  loadRoute(panel, '/panel');
  return panel;
}
