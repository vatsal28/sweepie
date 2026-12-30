import { app, ipcMain, nativeImage, systemPreferences, type BrowserWindow } from 'electron';
import fs from 'node:fs/promises';

const isMac = process.platform === 'darwin';

/** Large enough for a practice desktop icon, small enough for a list row. */
type IconSize = 'list' | 'desktop';

/** Electron only looks icons up by file type on Windows, which gives folders a disk drive's icon. */
const WINDOWS_FOLDER_ICON = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">' +
    '<linearGradient id="front" x2="0" y2="1"><stop stop-color="#ffdc73"/><stop offset="1" stop-color="#f7bd3f"/></linearGradient>' +
    '<path fill="#dc9a24" d="M2 8a2 2 0 0 1 2-2h7.2a2 2 0 0 1 1.4.6L15 9h13a2 2 0 0 1 2 2v6H2z"/>' +
    '<rect x="2" y="11" width="28" height="16" rx="2" fill="url(#front)"/></svg>'
)}`;

async function readFileIcon(filePath: string, size: IconSize): Promise<string | null> {
  try {
    if (process.platform === 'win32' && (await fs.stat(filePath)).isDirectory()) {
      return WINDOWS_FOLDER_ICON;
    }
    const image =
      size === 'desktop'
        ? await nativeImage.createThumbnailFromPath(filePath, { width: 64, height: 64 })
        : await app.getFileIcon(filePath, { size: 'normal' });
    // On Windows the icon comes at the display's own scale, and anything smaller looks blurred
    return image.toDataURL({ scaleFactor: isMac ? 2 : Math.max(1, ...image.getScaleFactors()) });
  } catch {
    // Quick Look can refuse a file that Finder still has an icon for
    return size === 'desktop' ? readFileIcon(filePath, 'list') : null;
  }
}

function getAccentColor(): string | null {
  if (process.platform === 'linux') return null;
  return `#${systemPreferences.getAccentColor().slice(0, 6)}`;
}

/** Gives the UI the icons and accent colour the rest of the system is using. */
export function registerNativeAssets(windows: BrowserWindow[]): void {
  ipcMain.handle('sweepie:get-file-icons', async (_event, paths: string[], size: IconSize) => {
    const icons = await Promise.all(
      paths.map(async (filePath) => [filePath, await readFileIcon(filePath, size)] as const)
    );
    return Object.fromEntries(icons.filter(([, icon]) => icon !== null));
  });

  ipcMain.handle('sweepie:get-accent-color', getAccentColor);

  const pushAccentColor = () => {
    for (const win of windows) {
      if (!win.isDestroyed()) win.webContents.send('sweepie:accent-color', getAccentColor());
    }
  };
  if (isMac) {
    systemPreferences.subscribeNotification('AppleColorPreferencesChangedNotification', pushAccentColor);
  } else if (process.platform === 'win32') {
    systemPreferences.on('accent-color-changed', pushAccentColor);
  }
}
