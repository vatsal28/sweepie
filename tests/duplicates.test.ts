import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { findDuplicateGroups } from '../src/core/duplicates';
import { readDirectoryEntries } from '../src/core/scanner';

let tempDir = '';

afterEach(async () => {
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
    tempDir = '';
  }
});

describe('findDuplicateGroups', () => {
  it('detects exact SHA-256 duplicates and prefers the clean original as keeper', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-dup-'));
    await fs.writeFile(path.join(tempDir, 'report.pdf'), 'SAME_CONTENT_12345');
    await fs.writeFile(path.join(tempDir, 'report (1).pdf'), 'SAME_CONTENT_12345');
    await fs.writeFile(path.join(tempDir, 'report - Copy.pdf'), 'SAME_CONTENT_12345');
    await fs.writeFile(path.join(tempDir, 'different.pdf'), 'DIFF_CONTENT_12345'); // Same byte length!
    await fs.writeFile(path.join(tempDir, 'empty1.txt'), '');
    await fs.writeFile(path.join(tempDir, 'empty2.txt'), '');

    const { entries } = await readDirectoryEntries(tempDir);
    const groups = await findDuplicateGroups(entries);

    expect(groups).toHaveLength(1);
    expect(groups[0].keeper.name).toBe('report.pdf');
    expect(groups[0].duplicates.map((d) => d.name).sort()).toEqual([
      'report (1).pdf',
      'report - Copy.pdf'
    ]);
  });

  it('does not read files that would have to be downloaded first', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-dup-'));
    await fs.writeFile(path.join(tempDir, 'video.mp4'), 'SAME');
    await fs.writeFile(path.join(tempDir, 'video (1).mp4'), 'SAME');
    const { entries } = await readDirectoryEntries(tempDir);

    expect(await findDuplicateGroups(entries)).toHaveLength(1);
    const online = entries.map((entry) => ({ ...entry, isOnlineOnly: true }));
    expect(await findDuplicateGroups(online)).toEqual([]);
  });
});
