import fs from 'node:fs/promises';
import path from 'node:path';
import { getHistoryDir } from './config';
import type { SavedIconPosition, UndoResult, UndoSession } from './types';

const SAVE_ATTEMPTS = 5;

export interface TrashedItemRef {
  sourcePath: string;
  trashedPath?: string;
  trashedFileId?: string;
}

export interface UndoAdapters {
  restoreTrashFn?: (
    filePaths: string[],
    trashedItems?: TrashedItemRef[]
  ) => Promise<{ restored: string[]; notFound: string[]; errors: string[] }>;
  restoreIconPositionsFn?: (
    positions: SavedIconPosition[]
  ) => Promise<{ positioned: number; missing: number; autoArrange: boolean }>;
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** The original path, or a free name beside it if something else is there now. */
export async function resolveRestorePath(originalPath: string): Promise<string> {
  if (!(await exists(originalPath))) return originalPath;
  const dir = path.dirname(originalPath);
  const ext = path.extname(originalPath);
  const stem = path.basename(originalPath, ext);
  let i = 1;
  while (true) {
    const candidate = path.join(dir, `${stem} (restored ${i})${ext}`);
    if (!(await exists(candidate))) return candidate;
    i++;
  }
}

export async function saveUndoSession(
  session: UndoSession,
  historyDir = getHistoryDir()
): Promise<string> {
  await fs.mkdir(historyDir, { recursive: true });
  const filePath = path.join(historyDir, `${session.sessionId}.json`);
  const json = JSON.stringify(session, null, 2);
  // Swap in a finished copy so quitting mid-write can't corrupt the existing journal
  const tempPath = `${filePath}.tmp`;
  for (let attempt = 1; ; attempt++) {
    try {
      await fs.writeFile(tempPath, json, 'utf8');
      await fs.rename(tempPath, filePath);
      return filePath;
    } catch (err) {
      // Windows refuses to replace a file another process (e.g. antivirus) briefly has open
      if (attempt === SAVE_ATTEMPTS) {
        await fs.rm(tempPath, { force: true }).catch(() => undefined);
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 100));
    }
  }
}

export async function listUndoSessions(
  historyDir = getHistoryDir()
): Promise<UndoSession[]> {
  try {
    const files = await fs.readdir(historyDir);
    const sessions: UndoSession[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      try {
        const raw = await fs.readFile(path.join(historyDir, file), 'utf8');
        sessions.push(JSON.parse(raw) as UndoSession);
      } catch {
        // Ignore malformed journal files
      }
    }
    return sessions.sort((a, b) => b.executedAt.localeCompare(a.executedAt));
  } catch {
    return [];
  }
}

export async function loadUndoSession(
  sessionId: string,
  historyDir = getHistoryDir()
): Promise<UndoSession | null> {
  try {
    const raw = await fs.readFile(path.join(historyDir, `${sessionId}.json`), 'utf8');
    return JSON.parse(raw) as UndoSession;
  } catch {
    return null;
  }
}

export async function undoSession(
  sessionId: string,
  historyDir = getHistoryDir(),
  adapters?: UndoAdapters
): Promise<UndoResult> {
  const session = await loadUndoSession(sessionId, historyDir);
  if (!session) {
    return {
      sessionId,
      restoredCount: 0,
      restoredTrashCount: 0,
      restoredIconPosCount: 0,
      trashedNoteCount: 0,
      errors: [`Session "${sessionId}" not found`]
    };
  }

  let restoredCount = 0;
  let restoredTrashCount = 0;
  let restoredIconPosCount = 0;
  let trashedNoteCount = 0;
  const errors: string[] = [];
  const trashedPaths: string[] = [];
  const trashedItems: TrashedItemRef[] = [];

  for (const record of [...session.records].reverse()) {
    if (record.status === 'trashed') {
      trashedPaths.push(record.sourcePath);
      trashedItems.push({
        sourcePath: record.sourcePath,
        trashedPath: record.trashedPath,
        trashedFileId: record.trashedFileId
      });
      continue;
    }
    if (record.status !== 'moved' || !record.targetPath) continue;

    try {
      if (!(await exists(record.targetPath))) {
        errors.push(`File already moved or missing: ${path.basename(record.targetPath)}`);
        continue;
      }
      const restoreDest = await resolveRestorePath(record.sourcePath);
      await fs.rename(record.targetPath, restoreDest);
      restoredCount++;
    } catch (err) {
      errors.push(
        `Could not restore ${path.basename(record.sourcePath)}: ${(err as Error).message}`
      );
    }
  }

  // Clean up any category directories we created if they are now empty
  for (const dir of [...session.createdDirs].reverse()) {
    try {
      const children = await fs.readdir(dir);
      if (children.length === 0) {
        await fs.rmdir(dir);
      }
    } catch {
      // Ignore if already removed or non-empty
    }
  }

  // Auto-restore trashed items directly out of OS Trash / Recycle Bin when adapter is available
  if (trashedPaths.length > 0) {
    if (adapters?.restoreTrashFn) {
      try {
        const rbRes = await adapters.restoreTrashFn(trashedPaths, trashedItems);
        restoredTrashCount = rbRes.restored.length;
        trashedNoteCount = rbRes.notFound.length;
        errors.push(...rbRes.errors);
      } catch (err) {
        trashedNoteCount = trashedPaths.length;
        errors.push(`Trash restore error: ${(err as Error).message}`);
      }
    } else {
      trashedNoteCount = trashedPaths.length;
    }
  }

  // Snap real Desktop icons back to their exact saved (rawX, rawY) positions
  if (
    !session.isSandbox &&
    session.savedIconPositions &&
    session.savedIconPositions.length > 0 &&
    adapters?.restoreIconPositionsFn
  ) {
    try {
      const posRes = await adapters.restoreIconPositionsFn(session.savedIconPositions);
      restoredIconPosCount = posRes.positioned;
    } catch {
      // Purely cosmetic; files are already safely restored
    }
  }

  session.undoneAt = new Date().toISOString();
  await saveUndoSession(session, historyDir);

  return {
    sessionId,
    restoredCount,
    restoredTrashCount,
    restoredIconPosCount,
    trashedNoteCount,
    errors
  };
}
