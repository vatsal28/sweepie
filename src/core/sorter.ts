import fs from 'node:fs';
import path from 'node:path';
import type { SortRule, SweepSettings } from './types';
import type { FileEntryMeta } from './duplicates';

const SHORTCUT_EXTENSIONS = new Set(['.lnk', '.url', '.appref-ms']);

export function isShortcutFile(fileName: string): boolean {
  return SHORTCUT_EXTENSIONS.has(path.extname(fileName).toLowerCase());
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
): { category: string; targetPath: string } | null {
  if (entry.isDirectory) return null;
  if (settings.ignoreShortcuts && isShortcutFile(entry.name)) return null;

  const category = matchSortCategory(entry.name, settings.customRules);
  if (!category) return null;

  const targetDir = path.join(rootDir, category);
  const targetPath = resolveUniqueTargetPath(targetDir, entry.name, reservedPaths);
  return { category, targetPath };
}
