import fs from 'node:fs/promises';
import path from 'node:path';
import type { SweepSettings } from './types';
import type { FileEntryMeta } from './duplicates';
import { isShortcutFile } from './sorter';

const TEMP_EXTENSIONS = new Set([
  '.tmp',
  '.temp',
  '.bak',
  '.crdownload',
  '.part',
  '.partial',
  '.log'
]);

const INSTALLER_EXTENSIONS = new Set(['.exe', '.msi', '.msix', '.appx', '.dmg', '.pkg']);
const SCREENSHOT_PREFIXES = ['screenshot', 'capture', 'snip', 'screen shot'];
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface TrashSuggestion {
  reason: string;
}

export async function evaluateTrashSuggestion(
  entry: FileEntryMeta,
  settings: SweepSettings,
  nowMs = Date.now()
): Promise<TrashSuggestion | null> {
  const lower = entry.name.toLowerCase();
  const ext = path.extname(lower);
  const ageDays = Math.floor(Math.max(0, nowMs - entry.mtimeMs) / MS_PER_DAY);

  // Never suggest trashing shortcuts or macOS .app bundles automatically
  if (settings.ignoreShortcuts && isShortcutFile(entry.name)) {
    return null;
  }

  // Empty directories
  if (entry.isDirectory) {
    try {
      const children = await fs.readdir(entry.fullPath);
      if (children.length === 0) {
        return { reason: 'Empty folder with no files inside' };
      }
    } catch {
      return null;
    }
    return null;
  }

  // Empty 0-byte files
  if (entry.sizeBytes === 0) {
    return { reason: 'Empty file (0 bytes)' };
  }

  // Temp / partial download leftovers
  if (TEMP_EXTENSIONS.has(ext) || lower.startsWith('~$')) {
    return { reason: `Temporary or leftover file (${ext || '~$'})` };
  }

  // Old installers
  if (INSTALLER_EXTENSIONS.has(ext) && ageDays >= settings.installerAgeDays) {
    return {
      reason: `Old installer (${ageDays} days since modified)`
    };
  }

  // Old screenshots
  if (
    IMAGE_EXTENSIONS.has(ext) &&
    SCREENSHOT_PREFIXES.some((p) => lower.startsWith(p)) &&
    ageDays >= settings.screenshotAgeDays
  ) {
    return {
      reason: `Old screenshot (${ageDays} days old)`
    };
  }

  // Large stale files
  const sizeMb = entry.sizeBytes / (1024 * 1024);
  if (sizeMb >= settings.largeFileMb && ageDays >= settings.largeFileAgeDays) {
    return {
      reason: `Large untouched file (${Math.round(sizeMb)} MB, ${ageDays} days old)`
    };
  }

  return null;
}
