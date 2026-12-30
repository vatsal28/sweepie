import fsPromises from 'node:fs/promises';
import path from 'node:path';
import type { TrashedLocation } from '../core/types';
import { resolveRestorePath, type TrashedItemRef } from '../core/undoJournal';

export interface TrashRestoreOutput {
  restored: string[];
  notFound: string[];
  errors: string[];
}

/** Everything in these folders by full path, or null if one of them can't be read. */
async function listItems(dirs: string[]): Promise<Set<string> | null> {
  try {
    const lists = await Promise.all(
      dirs.map(async (dir) => (await fsPromises.readdir(dir)).map((name) => path.join(dir, name)))
    );
    return new Set(lists.flat());
  } catch {
    return null;
  }
}

export async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fsPromises.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** Identifies a file across renames, so a path can be checked for still holding the same item. */
async function readFileId(filePath: string): Promise<string | undefined> {
  try {
    const st = await fsPromises.lstat(filePath);
    return `${st.ino}:${Math.round(st.birthtimeMs)}`;
  } catch {
    return undefined;
  }
}

/**
 * Trashes a file and records where it landed for Full Undo.
 *
 * Prefers the path `trashFn` reports. Otherwise looks for the item in the Trash, accepting only
 * the same file: both systems rename items on the way in, so a matching name can belong to an
 * older, unrelated file.
 */
export async function trackTrashedFile(
  filePath: string,
  trashFn: (targetPath: string) => Promise<string | void>,
  findTrashDirs: () => Promise<string[]>
): Promise<TrashedLocation | undefined> {
  const originalId = await readFileId(filePath);
  const before = await listItems(await findTrashDirs());
  const reportedPath = await trashFn(filePath);
  if (reportedPath) {
    return {
      trashedPath: reportedPath,
      trashedFileId: (await readFileId(reportedPath)) ?? originalId
    };
  }
  if (!originalId) return undefined;

  // Asked again because Windows creates the Recycle Bin folder the first time it is needed
  const dirs = await findTrashDirs();
  const after = await listItems(dirs);
  const candidates =
    before && after
      ? [...after].filter((item) => !before.has(item))
      : dirs.map((dir) => path.join(dir, path.basename(filePath)));
  for (const candidate of candidates) {
    if ((await readFileId(candidate)) === originalId) {
      return { trashedPath: candidate, trashedFileId: originalId };
    }
  }
  return undefined;
}

/**
 * Moves trashed items back using the recorded `trashedPath`. Anything that can't be confirmed as
 * the same file is reported as not found, because restoring the wrong file is worse than
 * restoring none.
 */
export async function restoreTrashedFiles(
  filePaths: string[],
  trashedItems?: TrashedItemRef[],
  onRestored?: (trashedPath: string) => Promise<void>
): Promise<TrashRestoreOutput> {
  const restored: string[] = [];
  const notFound: string[] = [];
  const errors: string[] = [];

  const refs: TrashedItemRef[] =
    trashedItems && trashedItems.length > 0
      ? trashedItems
      : filePaths.map((sourcePath) => ({ sourcePath }));

  for (const ref of refs) {
    const { trashedPath, trashedFileId } = ref;
    const currentId = trashedPath ? await readFileId(trashedPath) : undefined;
    // Journals written before trashedFileId existed can only be matched by path
    if (!trashedPath || !currentId || (trashedFileId && trashedFileId !== currentId)) {
      notFound.push(ref.sourcePath);
      continue;
    }

    try {
      await fsPromises.mkdir(path.dirname(ref.sourcePath), { recursive: true });
      const destPath = await resolveRestorePath(ref.sourcePath);
      await fsPromises.rename(trashedPath, destPath);
      restored.push(ref.sourcePath);
      await onRestored?.(trashedPath);
    } catch (err) {
      errors.push(
        `Could not restore ${path.basename(ref.sourcePath)}: ${(err as Error).message}`
      );
    }
  }

  return { restored, notFound, errors };
}
