import type { DesktopIconPoint, SavedIconPosition, TrashedLocation } from '../core/types';
import type { TrashedItemRef } from '../core/undoJournal';
import {
  createMacosDesktopPositionSession,
  getMacosDesktopIcons,
  restoreFromMacosTrash,
  restoreMacosDesktopIconPositions,
  trashMacosItem
} from './macosIcons';
import {
  createDesktopPositionSession as createWindowsDesktopPositionSession,
  getWindowsDesktopIcons,
  restoreFromWindowsRecycleBin,
  restoreWindowsDesktopIconPositions,
  type DesktopPositionSession,
  type IconPositionRestoreOutput,
  type RecycleBinRestoreOutput,
  type ScreenPointConverter
} from './windowsIcons';

export type {
  DesktopPositionSession,
  IconPositionRestoreOutput,
  RecycleBinRestoreOutput,
  ScreenPointConverter
};

export async function getDesktopIcons(
  toDipPoint?: ScreenPointConverter
): Promise<DesktopIconPoint[]> {
  if (process.platform === 'darwin') {
    return getMacosDesktopIcons(toDipPoint);
  }
  if (process.platform === 'win32') {
    return getWindowsDesktopIcons(toDipPoint);
  }
  return [];
}

export async function restoreDesktopIconPositions(
  targets: SavedIconPosition[]
): Promise<IconPositionRestoreOutput> {
  if (process.platform === 'darwin') {
    return restoreMacosDesktopIconPositions(targets);
  }
  if (process.platform === 'win32') {
    return restoreWindowsDesktopIconPositions(targets);
  }
  return { positioned: 0, missing: 0, autoArrange: false };
}

export async function createDesktopPositionSession(): Promise<DesktopPositionSession | null> {
  if (process.platform === 'darwin') {
    return createMacosDesktopPositionSession();
  }
  if (process.platform === 'win32') {
    return createWindowsDesktopPositionSession();
  }
  return null;
}

export async function trashDesktopItem(
  filePath: string,
  nativeTrashFn: (targetPath: string) => Promise<void>
): Promise<TrashedLocation | undefined> {
  if (process.platform === 'darwin') {
    return trashMacosItem(filePath, nativeTrashFn);
  }
  await nativeTrashFn(filePath);
  return undefined;
}

export async function restoreFromSystemTrash(
  filePaths: string[],
  trashedItems?: TrashedItemRef[]
): Promise<RecycleBinRestoreOutput> {
  if (process.platform === 'darwin') {
    return restoreFromMacosTrash(filePaths, trashedItems);
  }
  if (process.platform === 'win32') {
    return restoreFromWindowsRecycleBin(filePaths);
  }
  return { restored: [], notFound: filePaths, errors: [] };
}
