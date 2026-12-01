import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/config';
import { executeSweepActions } from '../src/core/executor';
import { resetSandboxDesktop } from '../src/core/sandbox';
import { scanDesktop } from '../src/core/scanner';
import { undoSession } from '../src/core/undoJournal';

let tempBase = '';

afterEach(async () => {
  if (tempBase) {
    await fs.rm(tempBase, { recursive: true, force: true });
    tempBase = '';
  }
});

describe('executor & undoJournal end-to-end', () => {
  it('scans sandbox clutter, sweeps safely, blocks path traversal, and restores moves on Undo', async () => {
    tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-e2e-'));
    const sandboxDir = path.join(tempBase, 'sandbox');
    const historyDir = path.join(tempBase, 'history');
    const trashedPaths: string[] = [];

    await resetSandboxDesktop(sandboxDir);

    const plan = await scanDesktop({
      rootDir: sandboxDir,
      isSandbox: true,
      settings: DEFAULT_SETTINGS
    });

    const dupActions = plan.actions.filter((a) => a.kind === 'duplicate');
    const sortActions = plan.actions.filter((a) => a.kind === 'sort');
    const trashActions = plan.actions.filter((a) => a.kind === 'trash-suggestion');

    expect(dupActions.length).toBe(2);
    expect(sortActions.length).toBeGreaterThanOrEqual(4);
    expect(trashActions.length).toBeGreaterThanOrEqual(4);
    // Trash suggestions must default to unchecked for safety
    expect(trashActions.every((a) => !a.selected)).toBe(true);

    // Inject an adversarial path-traversal action to verify hard safety guard
    const actionsToRun = [
      ...plan.actions,
      {
        id: 'evil-escape',
        kind: 'duplicate' as const,
        sourcePath: path.resolve(sandboxDir, '..', 'outside.txt'),
        fileName: 'outside.txt',
        isDirectory: false,
        reason: 'adversarial',
        sizeBytes: 10,
        selected: true
      }
    ];

    const trashedContents = new Map<string, string>();
    const session = await executeSweepActions({
      rootDir: sandboxDir,
      isSandbox: false,
      actions: actionsToRun,
      historyDir,
      savedIconPositions: [
        { filePath: path.join(sandboxDir, 'Meeting_Notes.md'), rawX: 20, rawY: 160 }
      ],
      trashFn: async (filePath) => {
        trashedPaths.push(filePath);
        trashedContents.set(filePath, await fs.readFile(filePath, 'utf8'));
        await fs.rm(filePath, { recursive: true, force: true });
      }
    });

    const blocked = session.records.find((r) => r.actionId === 'evil-escape');
    expect(blocked?.status).toBe('failed');
    expect(blocked?.error).toContain('outside active desktop root');

    // Duplicates trashed via Recycle Bin adapter, shortcuts untouched
    expect(trashedPaths).toHaveLength(2);
    const rootAfterSweep = await fs.readdir(sandboxDir);
    expect(rootAfterSweep).toContain('My Favorite App.lnk');
    expect(rootAfterSweep).toContain('Documents');

    // Full Undo restores moved files, recovers trashed files, and restores saved icon positions
    let restoredIconsCalled = 0;
    const undoRes = await undoSession(session.sessionId, historyDir, {
      restoreTrashFn: async (paths) => {
        for (const p of paths) {
          await fs.writeFile(p, trashedContents.get(p) ?? '', 'utf8');
        }
        return { restored: paths, notFound: [], errors: [] };
      },
      restoreIconPositionsFn: async (positions) => {
        restoredIconsCalled = positions.length;
        return { positioned: positions.length, missing: 0, autoArrange: false };
      }
    });
    expect(undoRes.errors).toHaveLength(0);
    expect(undoRes.restoredCount).toBe(sortActions.length);
    expect(undoRes.restoredTrashCount).toBe(2);
    expect(undoRes.restoredIconPosCount).toBe(1);
    expect(undoRes.trashedNoteCount).toBe(0);
    expect(restoredIconsCalled).toBe(1);

    const rootAfterUndo = await fs.readdir(sandboxDir);
    expect(rootAfterUndo).toContain('Meeting_Notes.md');
    expect(rootAfterUndo).toContain('Quarterly_Report.pdf');
    expect(rootAfterUndo).toContain('Quarterly_Report (1).pdf');
    expect(rootAfterUndo).not.toContain('Documents');
  });
});
