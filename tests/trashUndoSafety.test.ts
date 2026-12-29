import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeSweepActions } from '../src/core/executor';
import { undoSession } from '../src/core/undoJournal';
import {
  restoreFromMacosTrash,
  trashFileWithMacosTracking
} from '../src/platform/macosIcons';

const OLD = 'OLD resume, trashed months ago';
const CURRENT = 'CURRENT resume';

let tempBase = '';
let desktopFile = '';
let trashDir = '';
let historyDir = '';

beforeEach(async () => {
  tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-trash-safety-'));
  const desktopDir = path.join(tempBase, 'Desktop');
  trashDir = path.join(tempBase, 'Trash');
  historyDir = path.join(tempBase, 'history');
  desktopFile = path.join(desktopDir, 'Resume.pdf');
  await fs.mkdir(desktopDir);
  await fs.mkdir(trashDir);
  await fs.writeFile(path.join(trashDir, 'Resume.pdf'), OLD);
  await fs.writeFile(desktopFile, CURRENT);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(tempBase, { recursive: true, force: true });
});

/** macOS lets apps without Full Disk Access open Trash items by name but not list the folder. */
function denyListingTrash(): void {
  const realReaddir = fs.readdir.bind(fs) as (...args: unknown[]) => Promise<unknown>;
  vi.spyOn(fs, 'readdir').mockImplementation(((dir: unknown, ...rest: unknown[]) =>
    dir === trashDir
      ? Promise.reject(Object.assign(new Error('EPERM'), { code: 'EPERM' }))
      : realReaddir(dir, ...rest)) as never);
}

function sweepResume(trashFn: (filePath: string) => Promise<string | void>) {
  return executeSweepActions({
    rootDir: path.dirname(desktopFile),
    isSandbox: false,
    historyDir,
    actions: [
      {
        id: 'act-1',
        kind: 'duplicate',
        sourcePath: desktopFile,
        fileName: 'Resume.pdf',
        isDirectory: false,
        reason: 'Exact duplicate',
        sizeBytes: CURRENT.length,
        selected: true
      }
    ],
    trashFn: (filePath) => trashFileWithMacosTracking(filePath, trashFn, trashDir)
  });
}

const undo = (sessionId: string) =>
  undoSession(sessionId, historyDir, {
    restoreTrashFn: (paths, items) => restoreFromMacosTrash(paths, items)
  });

describe('macOS Trash undo never restores the wrong file', () => {
  it('restores the right file when the OS reports where a clashing item went', async () => {
    denyListingTrash();
    const renamed = path.join(trashDir, 'Resume 10-20-55-082.pdf');
    const session = await sweepResume(async (filePath) => {
      await fs.rename(filePath, renamed);
      return renamed;
    });

    const result = await undo(session.sessionId);

    expect(result.restoredTrashCount).toBe(1);
    expect(await fs.readFile(desktopFile, 'utf8')).toBe(CURRENT);
    expect(await fs.readFile(path.join(trashDir, 'Resume.pdf'), 'utf8')).toBe(OLD);
  });

  it('reports the item as missing instead of guessing by name when its location is unknown', async () => {
    denyListingTrash();
    const session = await sweepResume((filePath) =>
      fs.rename(filePath, path.join(trashDir, 'Resume 10-20-55-082.pdf'))
    );

    const result = await undo(session.sessionId);

    expect(result.restoredTrashCount).toBe(0);
    expect(result.trashedNoteCount).toBe(1);
    await expect(fs.access(desktopFile)).rejects.toThrow();
    expect(await fs.readFile(path.join(trashDir, 'Resume.pdf'), 'utf8')).toBe(OLD);
  });

  it('does not restore a different file that later took the same place in the Trash', async () => {
    const recorded = path.join(trashDir, 'Resume 2.pdf');
    const session = await sweepResume(async (filePath) => {
      await fs.rename(filePath, recorded);
      return recorded;
    });
    await fs.writeFile(path.join(tempBase, 'unrelated.pdf'), 'someone else’s file');
    await fs.rename(path.join(tempBase, 'unrelated.pdf'), recorded);

    const result = await undo(session.sessionId);

    expect(result.restoredTrashCount).toBe(0);
    await expect(fs.access(desktopFile)).rejects.toThrow();
    expect(await fs.readFile(recorded, 'utf8')).toBe('someone else’s file');
  });
});
