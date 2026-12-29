import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { executeSweepActions } from '../src/core/executor';
import type { SweepAction } from '../src/core/types';
import { listUndoSessions, undoSession } from '../src/core/undoJournal';

let tempBase = '';
let desktopDir = '';
let historyDir = '';
let actions: SweepAction[] = [];

beforeEach(async () => {
  tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-journal-'));
  desktopDir = path.join(tempBase, 'Desktop');
  historyDir = path.join(tempBase, 'history');
  await fs.mkdir(desktopDir);
  actions = [];
  for (let i = 0; i < 6; i++) {
    const fileName = `doc${i}.pdf`;
    const sourcePath = path.join(desktopDir, fileName);
    await fs.writeFile(sourcePath, `content ${i}`);
    actions.push({
      id: `act-${i}`,
      kind: 'sort',
      sourcePath,
      fileName,
      isDirectory: false,
      targetPath: path.join(desktopDir, 'Documents', fileName),
      category: 'Documents',
      reason: '',
      sizeBytes: 9,
      selected: true
    });
  }
});

afterEach(async () => {
  await fs.rm(tempBase, { recursive: true, force: true });
});

describe('undo journal durability', () => {
  it('can undo every finished move when the app dies mid-sweep', async () => {
    await expect(
      executeSweepActions({
        rootDir: desktopDir,
        isSandbox: false,
        actions,
        historyDir,
        trashFn: async () => undefined,
        onBeforeAction: async (_action, index) => {
          if (index === 4) throw new Error('app quit');
        }
      })
    ).rejects.toThrow('app quit');
    expect(await fs.readdir(path.join(desktopDir, 'Documents'))).toHaveLength(4);

    const sessions = await listUndoSessions(historyDir);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].records).toHaveLength(4);

    const result = await undoSession(sessions[0].sessionId, historyDir);
    expect(result.restoredCount).toBe(4);
    expect((await fs.readdir(desktopDir)).sort()).toEqual(actions.map((a) => a.fileName));
  });

  it('has each move on disk before moving on, in one session file', async () => {
    const recordsOnDisk: number[] = [];
    await executeSweepActions({
      rootDir: desktopDir,
      isSandbox: false,
      actions,
      historyDir,
      trashFn: async () => undefined,
      onAfterAction: async () => {
        const [session] = await listUndoSessions(historyDir);
        recordsOnDisk.push(session?.records.length ?? 0);
      }
    });
    expect(recordsOnDisk).toEqual([1, 2, 3, 4, 5, 6]);
    expect(await fs.readdir(historyDir)).toHaveLength(1);
  });
});
