import { app, ipcMain, shell } from 'electron';
import fs from 'node:fs/promises';
import { askForFinderAccess } from '../platform/macosIcons';

/** The two things macOS asks people about before Sweepie can work on their real Desktop. */
export type AccessKind = 'desktop' | 'finder';

const PRIVACY_PANES: Record<AccessKind, string> = {
  desktop: 'Privacy_FilesAndFolders',
  finder: 'Privacy_Automation'
};

/** macOS shows its prompt the first time the folder is read, and the read waits for the answer. */
async function canReadDesktop(): Promise<boolean> {
  try {
    await fs.readdir(app.getPath('desktop'));
    return true;
  } catch {
    return false;
  }
}

export function registerAccessHandlers(): void {
  ipcMain.handle('sweepie:request-access', (_event, kind: AccessKind) =>
    kind === 'desktop' ? canReadDesktop() : askForFinderAccess()
  );
  ipcMain.handle('sweepie:open-privacy-settings', (_event, kind: AccessKind) =>
    shell.openExternal(
      `x-apple.systempreferences:com.apple.preference.security?${PRIVACY_PANES[kind]}`
    )
  );
}

/** Says what to do about it when macOS is the reason a folder can't be read. */
export function explainReadError(err: unknown): Error {
  const code = (err as NodeJS.ErrnoException).code;
  if (process.platform === 'darwin' && (code === 'EPERM' || code === 'EACCES')) {
    return new Error(
      'macOS is keeping your Desktop private. To allow Sweepie, open System Settings > Privacy & Security > Files & Folders.'
    );
  }
  return err as Error;
}
