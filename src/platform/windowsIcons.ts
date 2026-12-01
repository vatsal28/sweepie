import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { DesktopIconPoint, SavedIconPosition } from '../core/types';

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

export interface RecycleBinRestoreOutput {
  restored: string[];
  notFound: string[];
  errors: string[];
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

async function withTempJsonFile<T>(
  payload: unknown,
  fn: (tempFilePath: string) => Promise<T>
): Promise<T> {
  const tempPath = path.join(
    os.tmpdir(),
    `sweepie-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.json`
  );
  await fsPromises.writeFile(tempPath, JSON.stringify(payload), 'utf8');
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
 * Restores previously trashed files/folders directly from the Windows Recycle Bin
 * by matching their exact original full path.
 */
export async function restoreFromWindowsRecycleBin(
  filePaths: string[]
): Promise<RecycleBinRestoreOutput> {
  if (process.platform !== 'win32' || filePaths.length === 0) {
    return { restored: [], notFound: filePaths, errors: [] };
  }

  const scriptPath = resolvePlatformScript('restoreFromRecycleBin.ps1');
  if (!scriptPath) {
    return {
      restored: [],
      notFound: filePaths,
      errors: ['Recycle Bin helper script not found']
    };
  }

  return withTempJsonFile(filePaths, async (jsonPath) => {
    const stdout = await runPowerShellScript(
      scriptPath,
      ['-InputPath', jsonPath],
      18000
    );
    if (!stdout.startsWith('{')) {
      return { restored: [], notFound: filePaths, errors: [] };
    }
    try {
      const parsed = JSON.parse(stdout) as Partial<RecycleBinRestoreOutput>;
      return {
        restored: Array.isArray(parsed.restored) ? parsed.restored : [],
        notFound: Array.isArray(parsed.notFound) ? parsed.notFound : [],
        errors: Array.isArray(parsed.errors) ? parsed.errors : []
      };
    } catch {
      return { restored: [], notFound: filePaths, errors: [] };
    }
  });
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
      child.stdin?.write(`${JSON.stringify(targets)}\n`);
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
