import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { DesktopIconPoint, SavedIconPosition, TrashedLocation } from '../core/types';
import type { TrashedItemRef } from '../core/undoJournal';
import { restoreTrashedFiles, trackTrashedFile, type TrashRestoreOutput } from './trash';

export type ScreenPointConverter = (pt: { x: number; y: number }) => { x: number; y: number };

interface RawIconPoint {
  filePath?: string;
  fileName?: string;
  x?: number;
  y?: number;
  rawX?: number;
  rawY?: number;
  spacingX?: number;
  spacingY?: number;
}

export interface IconPositionRestoreOutput {
  positioned: number;
  missing: number;
  autoArrange: boolean;
}

function resolvePlatformScript(scriptName: string): string | null {
  const candidates = [
    // Packaged app: always prefer real unpacked extraResources outside app.asar!
    ...(process.resourcesPath
      ? [path.join(process.resourcesPath, 'platform', scriptName)]
      : []),
    // Dev / compiled TS: real file on disk
    path.join(__dirname, scriptName),
    path.resolve(__dirname, `../../src/platform/${scriptName}`)
  ];
  for (const candidate of candidates) {
    // PowerShell cannot execute scripts located inside an Electron .asar archive
    if (candidate.toLowerCase().includes('.asar')) continue;
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function runPowerShellScript(
  scriptPath: string,
  extraArgs: string[] = [],
  timeoutMs = 10000
): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      [
        '-STA',
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        scriptPath,
        ...extraArgs
      ],
      {
        timeout: timeoutMs,
        windowsHide: true,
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

/**
 * JSON with every non-ASCII character escaped. Windows PowerShell reads and writes its pipes in the
 * PC's legacy code page, which would garble names such as Café.pdf.
 */
function toAsciiJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[^\x00-\x7f]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
}

async function withTempJsonFile<T>(
  payload: unknown,
  fn: (tempFilePath: string) => Promise<T>
): Promise<T> {
  const tempPath = path.join(
    os.tmpdir(),
    `sweepie-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.json`
  );
  await fsPromises.writeFile(tempPath, toAsciiJson(payload), 'utf8');
  try {
    return await fn(tempPath);
  } finally {
    await fsPromises.unlink(tempPath).catch(() => undefined);
  }
}

/**
 * Queries real Windows Desktop icon screen coordinates + raw IFolderView client
 * coordinates via the Shell COM helper.
 */
export async function getWindowsDesktopIcons(
  toDipPoint?: ScreenPointConverter
): Promise<DesktopIconPoint[]> {
  if (process.platform !== 'win32') return [];

  const scriptPath = resolvePlatformScript('getDesktopIcons.ps1');
  if (!scriptPath) return [];

  const stdout = await runPowerShellScript(scriptPath, [], 6000);
  if (!stdout.startsWith('[')) return [];

  try {
    const raw = JSON.parse(stdout) as RawIconPoint[];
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
            : undefined,
        spacingY:
          typeof item.spacingY === 'number' && item.spacingY > 20
            ? item.spacingY
            : undefined
      });
    }
    return points;
  } catch {
    return [];
  }
}

/**
 * Snaps restored Windows Desktop icons back to their saved raw IFolderView coordinates.
 */
export async function restoreWindowsDesktopIconPositions(
  targets: SavedIconPosition[]
): Promise<IconPositionRestoreOutput> {
  if (process.platform !== 'win32' || targets.length === 0) {
    return { positioned: 0, missing: 0, autoArrange: false };
  }

  const scriptPath = resolvePlatformScript('setDesktopIcons.ps1');
  if (!scriptPath) {
    return { positioned: 0, missing: targets.length, autoArrange: false };
  }

  return withTempJsonFile(targets, async (jsonPath) => {
    const stdout = await runPowerShellScript(
      scriptPath,
      ['-InputPath', jsonPath],
      8000
    );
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

export interface DesktopPositionSession {
  position: (targets: SavedIconPosition[]) => Promise<IconPositionRestoreOutput>;
  close: () => void;
}

/**
 * Keeps a single compiled PowerShell/COM worker alive so icons can be positioned
 * one-by-one in < 5ms per icon during the live carry-and-place animation!
 */
export async function createDesktopPositionSession(): Promise<DesktopPositionSession | null> {
  if (process.platform !== 'win32') return null;
  const scriptPath = resolvePlatformScript('setDesktopIcons.ps1');
  if (!scriptPath) return null;

  const child = spawn(
    'powershell.exe',
    [
      '-STA',
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      scriptPath,
      '-Stream'
    ],
    {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore']
    }
  );

  let buffer = '';
  let waiter: ((line: string) => void) | null = null;
  let closed = false;

  const nextLine = (timeoutMs: number): Promise<string | null> =>
    new Promise((resolve) => {
      if (closed) {
        resolve(null);
        return;
      }
      const nlIdx = buffer.indexOf('\n');
      if (nlIdx >= 0) {
        const line = buffer.slice(0, nlIdx).trim();
        buffer = buffer.slice(nlIdx + 1);
        resolve(line);
        return;
      }
      const timer = setTimeout(() => {
        waiter = null;
        resolve(null);
      }, timeoutMs);
      waiter = (line: string) => {
        clearTimeout(timer);
        waiter = null;
        resolve(line);
      };
    });

  child.stdout?.on('data', (chunk: Buffer) => {
    buffer += chunk.toString('utf8');
    while (waiter) {
      const nlIdx = buffer.indexOf('\n');
      if (nlIdx < 0) break;
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      const fn = waiter;
      waiter = null;
      fn(line);
    }
  });

  child.on('exit', () => {
    closed = true;
    if (waiter) {
      const fn = waiter;
      waiter = null;
      fn('');
    }
  });

  const ready = await nextLine(6000);
  if (ready !== 'READY') {
    try {
      child.kill();
    } catch {
      // ignore
    }
    return null;
  }

  return {
    position: async (targets: SavedIconPosition[]) => {
      if (closed || targets.length === 0) {
        return { positioned: 0, missing: 0, autoArrange: false };
      }
      child.stdin?.write(`${toAsciiJson(targets)}\n`);
      const line = await nextLine(3000);
      if (!line || !line.startsWith('{')) {
        return { positioned: 0, missing: targets.length, autoArrange: false };
      }
      try {
        const parsed = JSON.parse(line) as Partial<IconPositionRestoreOutput>;
        return {
          positioned: typeof parsed.positioned === 'number' ? parsed.positioned : 0,
          missing: typeof parsed.missing === 'number' ? parsed.missing : 0,
          autoArrange: Boolean(parsed.autoArrange)
        };
      } catch {
        return { positioned: 0, missing: targets.length, autoArrange: false };
      }
    },
    close: () => {
      if (closed) return;
      closed = true;
      try {
        child.stdin?.write('EXIT\n');
        child.stdin?.end();
      } catch {
        // ignore
      }
    }
  };
}

/** This user's Recycle Bin folder on the drive a file is on. Everyone else's can't be opened. */
async function findRecycleBinDirs(filePath: string): Promise<string[]> {
  const bin = path.join(path.parse(path.resolve(filePath)).root, '$Recycle.Bin');
  const owners = await fsPromises.readdir(bin).catch(() => [] as string[]);
  const readable = await Promise.all(
    owners.map(async (owner) => {
      const dir = path.join(bin, owner);
      return (await fsPromises.readdir(dir).then(() => true, () => false)) ? dir : null;
    })
  );
  return readable.filter((dir) => dir !== null);
}

export function trashWindowsItem(
  filePath: string,
  nativeTrashFn: (targetPath: string) => Promise<void>
): Promise<TrashedLocation | undefined> {
  return trackTrashedFile(filePath, nativeTrashFn, () => findRecycleBinDirs(filePath));
}

/** The Recycle Bin keeps an item as $Rxxxxxx, and its original name and date in $Ixxxxxx. */
async function forgetRecycledItem(trashedPath: string): Promise<void> {
  const { dir, base } = path.parse(trashedPath);
  if (!base.startsWith('$R')) return;
  await fsPromises.unlink(path.join(dir, `$I${base.slice(2)}`)).catch(() => undefined);
}

export function restoreFromWindowsRecycleBin(
  filePaths: string[],
  trashedItems?: TrashedItemRef[]
): Promise<TrashRestoreOutput> {
  return restoreTrashedFiles(filePaths, trashedItems, forgetRecycledItem);
}
