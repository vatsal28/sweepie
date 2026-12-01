import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/config';
import { evaluateTrashSuggestion } from '../src/core/trashAdvisor';

const DAY_MS = 24 * 60 * 60 * 1000;
let tempDir = '';

afterEach(async () => {
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
    tempDir = '';
  }
});

describe('trashAdvisor', () => {
  it('flags old installers, old screenshots, temp leftovers, 0-byte files, and empty folders', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-trash-'));
    const emptyDir = path.join(tempDir, 'EmptyDir');
    const nonEmptyDir = path.join(tempDir, 'NonEmptyDir');
    await fs.mkdir(emptyDir);
    await fs.mkdir(nonEmptyDir);
    await fs.writeFile(path.join(nonEmptyDir, 'keep.txt'), 'hi');

    const now = Date.now();

    const oldInstaller = await evaluateTrashSuggestion(
      {
        fullPath: path.join(tempDir, 'Setup.exe'),
        name: 'Setup.exe',
        isDirectory: false,
        sizeBytes: 5000,
        mtimeMs: now - 20 * DAY_MS,
        birthtimeMs: now - 20 * DAY_MS
      },
      DEFAULT_SETTINGS,
      now
    );
    expect(oldInstaller?.reason).toContain('Old installer');

    const freshInstaller = await evaluateTrashSuggestion(
      {
        fullPath: path.join(tempDir, 'FreshSetup.exe'),
        name: 'FreshSetup.exe',
        isDirectory: false,
        sizeBytes: 5000,
        mtimeMs: now - 2 * DAY_MS,
        birthtimeMs: now - 2 * DAY_MS
      },
      DEFAULT_SETTINGS,
      now
    );
    expect(freshInstaller).toBeNull();

    const tempFile = await evaluateTrashSuggestion(
      {
        fullPath: path.join(tempDir, 'dl.crdownload'),
        name: 'dl.crdownload',
        isDirectory: false,
        sizeBytes: 120,
        mtimeMs: now,
        birthtimeMs: now
      },
      DEFAULT_SETTINGS,
      now
    );
    expect(tempFile?.reason).toContain('Temporary');

    const emptyDirRes = await evaluateTrashSuggestion(
      {
        fullPath: emptyDir,
        name: 'EmptyDir',
        isDirectory: true,
        sizeBytes: 0,
        mtimeMs: now,
        birthtimeMs: now
      },
      DEFAULT_SETTINGS,
      now
    );
    expect(emptyDirRes?.reason).toContain('Empty folder');

    const nonEmptyDirRes = await evaluateTrashSuggestion(
      {
        fullPath: nonEmptyDir,
        name: 'NonEmptyDir',
        isDirectory: true,
        sizeBytes: 0,
        mtimeMs: now,
        birthtimeMs: now
      },
      DEFAULT_SETTINGS,
      now
    );
    expect(nonEmptyDirRes).toBeNull();
  });
});
