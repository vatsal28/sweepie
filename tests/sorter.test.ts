import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/config';
import { matchSortCategory, planSortTarget } from '../src/core/sorter';

let tempDir = '';

afterEach(async () => {
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
    tempDir = '';
  }
});

describe('sorter', () => {
  it('prioritizes Screenshots prefix rules over general Images', () => {
    expect(matchSortCategory('Screenshot_2026_01.png', DEFAULT_SETTINGS.customRules)).toBe(
      'Screenshots'
    );
    expect(matchSortCategory('holiday.png', DEFAULT_SETTINGS.customRules)).toBe('Images');
    expect(matchSortCategory('budget.xlsx', DEFAULT_SETTINGS.customRules)).toBe('Documents');
  });

  it('keeps shortcuts untouched when ignoreShortcuts is true and avoids target collisions', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-sort-'));
    await fs.mkdir(path.join(tempDir, 'Documents'), { recursive: true });
    await fs.writeFile(path.join(tempDir, 'Documents', 'notes.md'), 'existing');

    const reserved = new Set<string>();
    const lnkPlan = planSortTarget(
      {
        fullPath: path.join(tempDir, 'App.lnk'),
        name: 'App.lnk',
        isDirectory: false,
        sizeBytes: 100,
        mtimeMs: Date.now(),
        birthtimeMs: Date.now()
      },
      tempDir,
      DEFAULT_SETTINGS,
      reserved
    );
    expect(lnkPlan).toBeNull();

    const mdPlan = planSortTarget(
      {
        fullPath: path.join(tempDir, 'notes.md'),
        name: 'notes.md',
        isDirectory: false,
        sizeBytes: 42,
        mtimeMs: Date.now(),
        birthtimeMs: Date.now()
      },
      tempDir,
      DEFAULT_SETTINGS,
      reserved
    );
    expect(mdPlan?.category).toBe('Documents');
    expect(path.basename(mdPlan!.targetPath)).toBe('notes (1).md');
  });
});
