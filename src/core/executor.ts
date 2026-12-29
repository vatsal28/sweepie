import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getHistoryDir, PROTECTED_NAMES } from './config';
import { resolveUniqueTargetPath } from './sorter';
import { saveUndoSession } from './undoJournal';
import type {
  SavedIconPosition,
  SweepAction,
  TrashedLocation,
  UndoRecord,
  UndoSession
} from './types';

export type TrashAdapter = (filePath: string) => Promise<TrashedLocation | void>;

export interface ExecuteSweepOptions {
  rootDir: string;
  isSandbox: boolean;
  actions: SweepAction[];
  trashFn: TrashAdapter;
  historyDir?: string;
  savedIconPositions?: SavedIconPosition[];
  signal?: AbortSignal;
  onBeforeAction?: (action: SweepAction, index: number, total: number) => Promise<void>;
  onAfterAction?: (
    action: SweepAction,
    record: UndoRecord,
    index: number,
    total: number
  ) => Promise<void>;
}

/**
 * Ensures `candidatePath` is strictly inside `rootDir` (prevents path traversal).
 */
export function isStrictlyInsideDir(rootDir: string, candidatePath: string): boolean {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const rel = path.relative(resolvedRoot, resolvedCandidate);
  return (
    rel.length > 0 &&
    !rel.startsWith('..') &&
    !path.isAbsolute(rel)
  );
}

async function dirExists(dirPath: string): Promise<boolean> {
  try {
    const st = await fs.stat(dirPath);
    return st.isDirectory();
  } catch {
    return false;
  }
}

export async function executeSweepActions(
  options: ExecuteSweepOptions
): Promise<UndoSession> {
  const {
    rootDir,
    isSandbox,
    actions,
    trashFn,
    historyDir = getHistoryDir(),
    savedIconPositions,
    signal,
    onBeforeAction,
    onAfterAction
  } = options;

  const selected = actions.filter((a) => a.selected);
  const sessionId = `sweep-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const createdDirs: string[] = [];
  const createdDirSet = new Set<string>();
  const records: UndoRecord[] = [];
  const reservedTargets = new Set<string>();

  const buildSession = (): UndoSession => ({
    sessionId,
    rootDir,
    isSandbox,
    executedAt: new Date().toISOString(),
    createdDirs,
    savedIconPositions:
      savedIconPositions && savedIconPositions.length > 0
        ? savedIconPositions
        : undefined,
    records
  });

  for (let i = 0; i < selected.length; i++) {
    if (signal?.aborted) break;
    const action = selected[i];

    if (onBeforeAction) {
      await onBeforeAction(action, i, selected.length);
    }
    if (signal?.aborted) break;

    const record = await executeSingleAction({
      action,
      rootDir,
      trashFn,
      createdDirs,
      createdDirSet,
      reservedTargets
    });
    records.push(record);
    // Sweeps can run for minutes, so journal every action as it lands: quitting or crashing
    // part-way must never leave moved files without an Undo.
    try {
      await saveUndoSession(buildSession(), historyDir);
    } catch (err) {
      throw new Error(
        `Stopped after "${action.fileName}" because the undo history could not be saved (${(err as Error).message})`
      );
    }

    if (onAfterAction) {
      await onAfterAction(action, record, i, selected.length);
    }
  }

  return buildSession();
}

async function executeSingleAction(params: {
  action: SweepAction;
  rootDir: string;
  trashFn: TrashAdapter;
  createdDirs: string[];
  createdDirSet: Set<string>;
  reservedTargets: Set<string>;
}): Promise<UndoRecord> {
  const { action, rootDir, trashFn, createdDirs, createdDirSet, reservedTargets } = params;

  // Hard safety checks
  if (!isStrictlyInsideDir(rootDir, action.sourcePath)) {
    return {
      actionId: action.id,
      kind: action.kind,
      sourcePath: action.sourcePath,
      status: 'failed',
      error: 'Blocked: source path is outside active desktop root'
    };
  }

  if (PROTECTED_NAMES.has(path.basename(action.sourcePath).toLowerCase())) {
    return {
      actionId: action.id,
      kind: action.kind,
      sourcePath: action.sourcePath,
      status: 'failed',
      error: 'Blocked: protected system file'
    };
  }

  try {
    if (action.kind === 'sort') {
      if (!action.targetPath || !isStrictlyInsideDir(rootDir, action.targetPath)) {
        return {
          actionId: action.id,
          kind: action.kind,
          sourcePath: action.sourcePath,
          status: 'failed',
          error: 'Blocked: invalid sort target path'
        };
      }

      const targetDir = path.dirname(action.targetPath);
      if (!(await dirExists(targetDir))) {
        await fs.mkdir(targetDir, { recursive: true });
        const key = path.resolve(targetDir).toLowerCase();
        if (!createdDirSet.has(key)) {
          createdDirSet.add(key);
          createdDirs.push(targetDir);
        }
      }

      // Re-verify collision safety at execution time so we never overwrite
      const safeTarget = resolveUniqueTargetPath(
        targetDir,
        path.basename(action.targetPath),
        reservedTargets
      );
      await fs.rename(action.sourcePath, safeTarget);

      return {
        actionId: action.id,
        kind: action.kind,
        sourcePath: action.sourcePath,
        targetPath: safeTarget,
        status: 'moved'
      };
    }

    // Duplicate or Trash Suggestion -> ALWAYS OS Trash / Recycle Bin via trashFn
    const trashed = await trashFn(action.sourcePath);
    return {
      actionId: action.id,
      kind: action.kind,
      sourcePath: action.sourcePath,
      ...(trashed ?? {}),
      status: 'trashed'
    };
  } catch (err) {
    return {
      actionId: action.id,
      kind: action.kind,
      sourcePath: action.sourcePath,
      targetPath: action.targetPath,
      status: 'failed',
      error: (err as Error).message
    };
  }
}
