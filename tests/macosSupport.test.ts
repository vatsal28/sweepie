import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, PROTECTED_NAMES } from '../src/core/config';
import { executeSweepActions } from '../src/core/executor';
import { computeNeatIconLayout } from '../src/core/iconArranger';
import { isShortcutFile, planSortTarget } from '../src/core/sorter';
import { evaluateTrashSuggestion } from '../src/core/trashAdvisor';
import { undoSession } from '../src/core/undoJournal';
import {
  restoreFromMacosTrash,
  trashFileWithMacosTracking
} from '../src/platform/macosIcons';

const DAY_MS = 24 * 60 * 60 * 1000;
let tempBase = '';

afterEach(async () => {
  if (tempBase) {
    await fs.rm(tempBase, { recursive: true, force: true });
    tempBase = '';
  }
});

describe('macOS support', () => {
  it('protects .localized and treats .app, .webloc, and .alias as shortcuts', async () => {
    tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-mac-rules-'));
    expect(PROTECTED_NAMES.has('.localized')).toBe(true);
    expect(isShortcutFile('Safari.webloc')).toBe(true);
    expect(isShortcutFile('Projects.alias')).toBe(true);
    expect(isShortcutFile('Sweepie.app')).toBe(true);

    const reserved = new Set<string>();
    const weblocPlan = planSortTarget(
      {
        fullPath: path.join(tempBase, 'Bookmark.webloc'),
        name: 'Bookmark.webloc',
        isDirectory: false,
        sizeBytes: 120,
        mtimeMs: Date.now(),
        birthtimeMs: Date.now()
      },
      tempBase,
      DEFAULT_SETTINGS,
      reserved
    );
    expect(weblocPlan).toBeNull();

    // Even an empty .app bundle directory must never be flagged for trash when ignoreShortcuts is true
    const emptyAppDir = path.join(tempBase, 'Empty.app');
    await fs.mkdir(emptyAppDir);
    const appSuggestion = await evaluateTrashSuggestion(
      {
        fullPath: emptyAppDir,
        name: 'Empty.app',
        isDirectory: true,
        sizeBytes: 0,
        mtimeMs: Date.now() - 40 * DAY_MS,
        birthtimeMs: Date.now() - 40 * DAY_MS
      },
      DEFAULT_SETTINGS
    );
    expect(appSuggestion).toBeNull();
  });

  it('flags old .dmg and .pkg installers in trashAdvisor', async () => {
    tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-mac-inst-'));
    const now = Date.now();

    const oldDmg = await evaluateTrashSuggestion(
      {
        fullPath: path.join(tempBase, 'Slack-4.0.dmg'),
        name: 'Slack-4.0.dmg',
        isDirectory: false,
        sizeBytes: 90_000_000,
        mtimeMs: now - 20 * DAY_MS,
        birthtimeMs: now - 20 * DAY_MS
      },
      DEFAULT_SETTINGS,
      now
    );
    expect(oldDmg?.reason).toContain('Old installer');

    const oldPkg = await evaluateTrashSuggestion(
      {
        fullPath: path.join(tempBase, 'Zoom.pkg'),
        name: 'Zoom.pkg',
        isDirectory: false,
        sizeBytes: 50_000_000,
        mtimeMs: now - 16 * DAY_MS,
        birthtimeMs: now - 16 * DAY_MS
      },
      DEFAULT_SETTINGS,
      now
    );
    expect(oldPkg?.reason).toContain('Old installer');
  });

  it('tracks exact timestamped ~/.Trash path and restores it cleanly on Full Undo', async () => {
    tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-mac-trash-'));
    const desktopDir = path.join(tempBase, 'Desktop');
    const mockTrashDir = path.join(tempBase, 'Trash');
    const historyDir = path.join(tempBase, 'history');
    await fs.mkdir(desktopDir, { recursive: true });
    await fs.mkdir(mockTrashDir, { recursive: true });

    // Pre-existing file with same name already in Trash (forces Finder-like collision suffix)
    await fs.writeFile(path.join(mockTrashDir, 'dup.txt'), 'older-trash-copy', 'utf8');

    const desktopFile = path.join(desktopDir, 'dup.txt');
    await fs.writeFile(desktopFile, 'fresh-desktop-copy', 'utf8');

    const session = await executeSweepActions({
      rootDir: desktopDir,
      isSandbox: false,
      historyDir,
      actions: [
        {
          id: 'act-1',
          kind: 'duplicate',
          sourcePath: desktopFile,
          fileName: 'dup.txt',
          isDirectory: false,
          reason: 'Exact duplicate',
          sizeBytes: 18,
          selected: true
        }
      ],
      trashFn: (filePath) =>
        trashFileWithMacosTracking(
          filePath,
          async (targetPath) => {
            // Simulate macOS Finder appending a timestamp suffix on Trash collision
            await fs.rename(targetPath, path.join(mockTrashDir, 'dup 14.32.01.txt'));
          },
          mockTrashDir
        )
    });

    expect(session.records[0].status).toBe('trashed');
    expect(session.records[0].trashedPath).toBe(
      path.join(mockTrashDir, 'dup 14.32.01.txt')
    );

    const undoRes = await undoSession(session.sessionId, historyDir, {
      restoreTrashFn: (paths, items) =>
        restoreFromMacosTrash(paths, items, mockTrashDir)
    });

    expect(undoRes.errors).toHaveLength(0);
    expect(undoRes.restoredTrashCount).toBe(1);
    expect(await fs.readFile(desktopFile, 'utf8')).toBe('fresh-desktop-copy');
    // Older pre-existing Trash item stays untouched!
    expect(await fs.readFile(path.join(mockTrashDir, 'dup.txt'), 'utf8')).toBe(
      'older-trash-copy'
    );
  });

  it('respects macOS menu-bar minOriginY and groups .app bundles with shortcuts', async () => {
    const layout = await computeNeatIconLayout({
      icons: [
        { filePath: '/Users/demo/Desktop/Notes.txt', fileName: 'Notes.txt', x: 500, y: 400, rawX: 500, rawY: 400, spacingX: 100, spacingY: 104 },
        { filePath: '/Users/demo/Desktop/Tool.app', fileName: 'Tool.app', x: 300, y: 200, rawX: 300, rawY: 200, spacingX: 100, spacingY: 104 },
        { filePath: '/Users/demo/Desktop/Docs', fileName: 'Docs', x: 200, y: 120, rawX: 200, rawY: 120, spacingX: 100, spacingY: 104 }
      ],
      workAreaHeightPx: 900,
      defaultOriginX: 64,
      defaultOriginY: 84,
      minOriginX: 48,
      minOriginY: 72,
      isDirectoryLookup: async (p) => p.endsWith('Docs') || p.endsWith('Tool.app')
    });

    expect(layout.map((l) => path.basename(l.filePath))).toEqual([
      'Docs',
      'Tool.app',
      'Notes.txt'
    ]);
    expect(layout[0].rawX).toBeGreaterThanOrEqual(48);
    expect(layout[0].rawY).toBeGreaterThanOrEqual(72);
  });
});
