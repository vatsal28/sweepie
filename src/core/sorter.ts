import fs from 'node:fs';
import path from 'node:path';
import type { SortRule, SweepSettings } from './types';
import type { FileEntryMeta } from './duplicates';

const SHORTCUT_EXTENSIONS = new Set([
  '.lnk',
  '.url',
  '.appref-ms',
  '.webloc',
  '.alias',
  '.app'
]);

const TEMP_DOWNLOAD_EXTENSIONS = new Set([
  '.crdownload',
  '.download',
  '.part',
  '.partial',
  '.opdownload',
  '.tmp',
  '.temp',
  '.bak'
]);

export function isShortcutFile(fileName: string): boolean {
  return SHORTCUT_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

export function isTemporaryDownloadFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  if (lower.startsWith('.') || lower.startsWith('~$')) return true;
  return TEMP_DOWNLOAD_EXTENSIONS.has(path.extname(lower));
}

export function sanitizeFolderName(rawName: string, fallback = 'For Review'): string {
  const cleaned = rawName
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\.\.+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

export function matchSortCategory(
  fileName: string,
  rules: SortRule[]
): string | null {
  const ext = path.extname(fileName).toLowerCase();
  const lowerName = fileName.toLowerCase();

  // First pass: check rules with explicit namePrefixes (e.g., Screenshots)
  for (const rule of rules) {
    if (rule.namePrefixes && rule.namePrefixes.length > 0) {
      const extMatch =
        rule.extensions.length === 0 ||
        rule.extensions.map((e) => e.toLowerCase()).includes(ext);
      const prefixMatch = rule.namePrefixes.some((p) =>
        lowerName.startsWith(p.toLowerCase())
      );
      if (extMatch && prefixMatch) {
        return rule.category;
      }
    }
  }

  // Second pass: standard extension rules
  for (const rule of rules) {
    if (rule.namePrefixes && rule.namePrefixes.length > 0) continue;
    if (rule.extensions.map((e) => e.toLowerCase()).includes(ext)) {
      return rule.category;
    }
  }

  return null;
}

/**
 * Generates a collision-safe destination path inside `targetDir`,
 * checking both the filesystem and any paths already reserved in this plan.
 */
export function resolveUniqueTargetPath(
  targetDir: string,
  fileName: string,
  reservedPaths: Set<string>
): string {
  const ext = path.extname(fileName);
  const stem = path.basename(fileName, ext);

  let attempt = 0;
  while (true) {
    const candidateName = attempt === 0 ? fileName : `${stem} (${attempt})${ext}`;
    const candidatePath = path.join(targetDir, candidateName);
    const normalizedKey = candidatePath.toLowerCase();
    if (!reservedPaths.has(normalizedKey) && !fs.existsSync(candidatePath)) {
      reservedPaths.add(normalizedKey);
      return candidatePath;
    }
    attempt++;
  }
}

export function planSortTarget(
  entry: FileEntryMeta,
  rootDir: string,
  settings: SweepSettings,
  reservedPaths: Set<string>
): { category: string; targetPath: string; isFallback?: boolean } | null {
  if (entry.isDirectory) return null;
  if (settings.ignoreShortcuts && isShortcutFile(entry.name)) return null;
  if (isTemporaryDownloadFile(entry.name)) return null;

  const matchedCategory = matchSortCategory(entry.name, settings.customRules);
  if (matchedCategory) {
    const safeCategory = sanitizeFolderName(matchedCategory, 'Sorted');
    const targetDir = path.join(rootDir, safeCategory);
    const targetPath = resolveUniqueTargetPath(targetDir, entry.name, reservedPaths);
    return { category: safeCategory, targetPath, isFallback: false };
  }

  if (settings.moveUnsureToReview) {
    const reviewCategory = sanitizeFolderName(settings.reviewFolderName || 'For Review');
    const targetDir = path.join(rootDir, reviewCategory);
    const targetPath = resolveUniqueTargetPath(targetDir, entry.name, reservedPaths);
    return { category: reviewCategory, targetPath, isFallback: true };
  }

  return null;
}
