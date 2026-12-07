import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/config';
import {
  isTemporaryDownloadFile,
  matchSortCategory,
  planSortTarget,
  sanitizeFolderName
} from '../src/core/sorter';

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

  it('routes unknown/unsure files to "For Review" and respects custom rules & temp download guards', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-review-'));
    const reserved = new Set<string>();

    // Unknown file type routes to "For Review" by default
    const arwPlan = planSortTarget(
      {
        fullPath: path.join(tempDir, 'DSC00931.ARW'),
        name: 'DSC00931.ARW',
        isDirectory: false,
        sizeBytes: 24_000_000,
        mtimeMs: Date.now(),
        birthtimeMs: Date.now()
      },
      tempDir,
      DEFAULT_SETTINGS,
      reserved
    );
    expect(arwPlan?.category).toBe('For Review');
    expect(arwPlan?.isFallback).toBe(true);

    // Custom user rule overrides "For Review"
    const customSettings = {
      ...DEFAULT_SETTINGS,
      customRules: [
        { category: 'RAW Photos', extensions: ['.arw', '.dng'] },
        ...DEFAULT_SETTINGS.customRules
      ]
    };
    const customArwPlan = planSortTarget(
      {
        fullPath: path.join(tempDir, 'DSC00932.ARW'),
        name: 'DSC00932.ARW',
        isDirectory: false,
        sizeBytes: 24_000_000,
        mtimeMs: Date.now(),
        birthtimeMs: Date.now()
      },
      tempDir,
      customSettings,
      reserved
    );
    expect(customArwPlan?.category).toBe('RAW Photos');
    expect(customArwPlan?.isFallback).toBe(false);

    // When moveUnsureToReview is disabled, unknown files stay untouched
    const disabledPlan = planSortTarget(
      {
        fullPath: path.join(tempDir, 'OccuPi.conf'),
        name: 'OccuPi.conf',
        isDirectory: false,
        sizeBytes: 512,
        mtimeMs: Date.now(),
        birthtimeMs: Date.now()
      },
      tempDir,
      { ...DEFAULT_SETTINGS, moveUnsureToReview: false },
      reserved
    );
    expect(disabledPlan).toBeNull();

    // Incomplete browser downloads and hidden files are never sorted prematurely
    expect(isTemporaryDownloadFile('movie.mp4.crdownload')).toBe(true);
    expect(isTemporaryDownloadFile('installer.dmg.download')).toBe(true);
    expect(isTemporaryDownloadFile('archive.zip.part')).toBe(true);
    expect(isTemporaryDownloadFile('.com.google.Chrome.123')).toBe(true);
    expect(isTemporaryDownloadFile('~$budget.docx')).toBe(true);
    expect(isTemporaryDownloadFile('finished.pdf')).toBe(false);

    const tempDlPlan = planSortTarget(
      {
        fullPath: path.join(tempDir, 'video.mp4.download'),
        name: 'video.mp4.download',
        isDirectory: false,
        sizeBytes: 1000,
        mtimeMs: Date.now(),
        birthtimeMs: Date.now()
      },
      tempDir,
      DEFAULT_SETTINGS,
      reserved
    );
    expect(tempDlPlan).toBeNull();

    // Folder name sanitization prevents path traversal
    expect(sanitizeFolderName('../For/Review?')).toBe('For Review');
    expect(sanitizeFolderName('   ')).toBe('For Review');
  });
});
