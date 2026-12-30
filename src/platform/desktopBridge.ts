import type { DesktopIconPoint, SavedIconPosition, TrashedLocation } from '../core/types';
import type { TrashedItemRef } from '../core/undoJournal';
import {
  createMacosDesktopPositionSession,
  getMacosDesktopIcons,
  restoreMacosDesktopIconPositions,
  trashMacosItem
} from './macosIcons';
import { restoreTrashedFiles, type TrashRestoreOutput } from './trash';
import {
  createDesktopPositionSession as createWindowsDesktopPositionSession,
  getWindowsDesktopIcons,
  restoreFromWindowsRecycleBin,
  restoreWindowsDesktopIconPositions,
  trashWindowsItem,
  type DesktopPositionSession,
  type IconPositionRestoreOutput,
  type ScreenPointConverter
} from './windowsIcons';

export type {
  DesktopPositionSession,
  IconPositionRestoreOutput,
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
  if (process.platform === 'win32') {
    return trashWindowsItem(filePath, nativeTrashFn);
  }
  await nativeTrashFn(filePath);
  return undefined;
}

export async function restoreFromSystemTrash(
  filePaths: string[],
  trashedItems?: TrashedItemRef[]
): Promise<TrashRestoreOutput> {
  if (process.platform === 'darwin') {
    return restoreTrashedFiles(filePaths, trashedItems);
  }
  if (process.platform === 'win32') {
    return restoreFromWindowsRecycleBin(filePaths, trashedItems);
  }
  return { restored: [], notFound: filePaths, errors: [] };
}
