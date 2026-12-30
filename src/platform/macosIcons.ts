import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { DesktopIconPoint, SavedIconPosition, TrashedLocation } from '../core/types';
import type { TrashedItemRef } from '../core/undoJournal';
import type {
  DesktopPositionSession,
  IconPositionRestoreOutput,
  RecycleBinRestoreOutput,
  ScreenPointConverter
} from './windowsIcons';

interface RawMacIconPoint {
  filePath?: string;
  fileName?: string;
  x?: number;
  y?: number;
  rawX?: number;
  rawY?: number;
  spacingX?: number;
  spacingY?: number;
}

function resolveMacPlatformScript(scriptName: string): string | null {
  const candidates = [
    ...(process.resourcesPath
      ? [path.join(process.resourcesPath, 'platform', scriptName)]
      : []),
    path.join(__dirname, scriptName),
    path.resolve(__dirname, `../../src/platform/${scriptName}`)
  ];
  for (const candidate of candidates) {
    if (candidate.toLowerCase().includes('.asar')) continue;
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function runJxaScript(
  scriptPath: string,
  extraArgs: string[] = [],
  timeoutMs = 10000
): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      '/usr/bin/osascript',
      ['-l', 'JavaScript', scriptPath, ...extraArgs],
      {
        timeout: timeoutMs,
        maxBuffer: 4 * 1024 * 1024
      },
      (err, stdout) => {
        if (err || !stdout) {
          resolve('');
          return;
        }
        resolve(stdout.trim());
      }
    );
  });
}

async function withTempJsonFile<T>(
  payload: unknown,
  fn: (tempFilePath: string) => Promise<T>
): Promise<T> {
  const tempPath = path.join(
    os.tmpdir(),
    `sweepie-mac-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.json`
  );
  await fsPromises.writeFile(tempPath, JSON.stringify(payload), 'utf8');
  try {
    return await fn(tempPath);
  } finally {
    await fsPromises.unlink(tempPath).catch(() => undefined);
  }
}

export function getMacosTrashDir(): string {
  return path.join(os.homedir(), '.Trash');
}

async function readDirNamesSafe(dirPath: string): Promise<Set<string> | null> {
  try {
    const names = await fsPromises.readdir(dirPath);
    return new Set(names);
  } catch {
    return null;
  }
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fsPromises.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function resolveRestorePath(originalPath: string): Promise<string> {
  if (!(await pathExists(originalPath))) return originalPath;
  const dir = path.dirname(originalPath);
  const ext = path.extname(originalPath);
  const stem = path.basename(originalPath, ext);
  let i = 1;
  while (true) {
    const candidate = path.join(dir, `${stem} (restored ${i})${ext}`);
    if (!(await pathExists(candidate))) return candidate;
    i++;
  }
}

/**
 * Sends Finder one harmless question, which makes macOS ask for permission the first time.
 * Resolves to whether Finder answered. Allows plenty of time for someone to read the prompt.
 */
export function askForFinderAccess(): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(
      '/usr/bin/osascript',
      ['-l', 'JavaScript', '-e', "Application('Finder').desktop.name()"],
      { timeout: 180_000 },
      (err) => resolve(!err)
    );
  });
}

/**
 * Queries real macOS Desktop icon logical screen coordinates via Finder JXA.
 */
export async function getMacosDesktopIcons(
  toDipPoint?: ScreenPointConverter
): Promise<DesktopIconPoint[]> {
  if (process.platform !== 'darwin') return [];

  const scriptPath = resolveMacPlatformScript('getDesktopIcons.jxa');
  if (!scriptPath) return [];

  const stdout = await runJxaScript(scriptPath, [], 15000);
  if (!stdout.startsWith('[')) return [];

  try {
    const raw = JSON.parse(stdout) as RawMacIconPoint[];
    const points: DesktopIconPoint[] = [];
    for (const item of raw) {
      if (!item.filePath || typeof item.x !== 'number' || typeof item.y !== 'number') {
        continue;
      }
      const converted = toDipPoint
        ? toDipPoint({ x: item.x, y: item.y })
        : { x: item.x, y: item.y };
      points.push({
        filePath: item.filePath,
        fileName: item.fileName || path.basename(item.filePath),
        x: Math.round(converted.x),
        y: Math.round(converted.y),
        rawX: typeof item.rawX === 'number' ? item.rawX : item.x,
        rawY: typeof item.rawY === 'number' ? item.rawY : item.y,
        spacingX:
          typeof item.spacingX === 'number' && item.spacingX > 20
            ? item.spacingX
            : 124,
        spacingY:
          typeof item.spacingY === 'number' && item.spacingY > 20
            ? item.spacingY
            : 112
      });
    }
    return points;
  } catch {
    return [];
  }
}

/**
 * Snaps macOS Desktop icons to their target global logical coordinates via Finder JXA.
 */
export async function restoreMacosDesktopIconPositions(
  targets: SavedIconPosition[]
): Promise<IconPositionRestoreOutput> {
  if (process.platform !== 'darwin' || targets.length === 0) {
    return { positioned: 0, missing: 0, autoArrange: false };
  }

  const scriptPath = resolveMacPlatformScript('setDesktopIcons.jxa');
  if (!scriptPath) {
    return { positioned: 0, missing: targets.length, autoArrange: false };
  }

  return withTempJsonFile(targets, async (jsonPath) => {
    const stdout = await runJxaScript(scriptPath, [jsonPath], 20000);
    if (!stdout.startsWith('{')) {
      return { positioned: 0, missing: targets.length, autoArrange: false };
    }
    try {
      const parsed = JSON.parse(stdout) as Partial<IconPositionRestoreOutput>;
      return {
        positioned: typeof parsed.positioned === 'number' ? parsed.positioned : 0,
        missing: typeof parsed.missing === 'number' ? parsed.missing : 0,
        autoArrange: Boolean(parsed.autoArrange)
      };
    } catch {
      return { positioned: 0, missing: targets.length, autoArrange: false };
    }
  });
}

/**
 * Creates a lightweight position session wrapper for macOS icon arrangement.
 */
export async function createMacosDesktopPositionSession(): Promise<DesktopPositionSession | null> {
  if (process.platform !== 'darwin') return null;
  const scriptPath = resolveMacPlatformScript('setDesktopIcons.jxa');
  if (!scriptPath) return null;

  return {
    position: (targets: SavedIconPosition[]) => restoreMacosDesktopIconPositions(targets),
    close: () => {
      // No persistent child process to tear down
    }
  };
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

/** Trashes an item through NSFileManager and returns its exact path in the Trash. */
async function trashWithFoundation(filePath: string): Promise<string | undefined> {
  const scriptPath = resolveMacPlatformScript('trashItem.jxa');
  if (!scriptPath) return undefined;
  const stdout = await runJxaScript(scriptPath, [filePath]);
  try {
    return (JSON.parse(stdout) as { trashedPath?: string | null }).trashedPath ?? undefined;
  } catch {
    return undefined;
  }
}

export async function trashMacosItem(
  filePath: string,
  nativeTrashFn: (targetPath: string) => Promise<void>
): Promise<TrashedLocation | undefined> {
  return trashFileWithMacosTracking(filePath, async (targetPath) => {
    await fsPromises.lstat(targetPath); // Missing files must fail, not count as trashed
    const exactPath = await trashWithFoundation(targetPath);
    if (exactPath) return exactPath;
    // The script may have trashed the item but failed to report where, so only retry if it remains
    if (await pathExists(targetPath)) await nativeTrashFn(targetPath);
    return undefined;
  });
}

/**
 * Trashes a file and records where it landed for Full Undo.
 *
 * Prefers the path `trashFn` reports. Otherwise looks for the item in the Trash, accepting only
 * the same file: when the name was already taken macOS renames the new item, so
 * ~/.Trash/<basename> can be an older, unrelated file.
 */
export async function trashFileWithMacosTracking(
  filePath: string,
  trashFn: (targetPath: string) => Promise<string | void>,
  trashDir = getMacosTrashDir()
): Promise<TrashedLocation | undefined> {
  const originalId = await readFileId(filePath);
  const before = await readDirNamesSafe(trashDir);
  const reportedPath = await trashFn(filePath);
  if (reportedPath) {
    return {
      trashedPath: reportedPath,
      trashedFileId: (await readFileId(reportedPath)) ?? originalId
    };
  }
  if (!originalId) return undefined;

  const after = await readDirNamesSafe(trashDir);
  const candidates =
    before && after
      ? [...after].filter((name) => !before.has(name))
      : [path.basename(filePath)];
  for (const name of candidates) {
    const candidate = path.join(trashDir, name);
    if ((await readFileId(candidate)) === originalId) {
      return { trashedPath: candidate, trashedFileId: originalId };
    }
  }
  return undefined;
}

/**
 * Restores previously trashed files/folders directly out of ~/.Trash on macOS
 * using the recorded `trashedPath`. Anything that can't be confirmed as the same file is
 * reported as not found, because restoring the wrong file is worse than restoring none.
 */
export async function restoreFromMacosTrash(
  filePaths: string[],
  trashedItems?: TrashedItemRef[]
): Promise<RecycleBinRestoreOutput> {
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
    } catch (err) {
      errors.push(
        `Could not restore ${path.basename(ref.sourcePath)} from Trash: ${(err as Error).message}`
      );
    }
  }

  return { restored, notFound, errors };
}
