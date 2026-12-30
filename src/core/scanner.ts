import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PROTECTED_NAMES } from './config';
import { findDuplicateGroups, type FileEntryMeta } from './duplicates';
import { getReclaimableBytes } from './planSummary';
import { planSortTarget, sanitizeFolderName } from './sorter';
import { evaluateTrashSuggestion } from './trashAdvisor';
import type {
  DesktopIconPoint,
  SweepAction,
  SweepPlan,
  SweepSettings
} from './types';

export function matchesIgnorePattern(name: string, patterns: string[]): boolean {
  const lower = name.toLowerCase();
  for (const raw of patterns) {
    const pattern = raw.trim().toLowerCase();
    if (!pattern) continue;
    if (pattern.includes('*')) {
      const escaped = pattern
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*');
      if (new RegExp(`^${escaped}$`, 'i').test(lower)) return true;
    } else if (lower === pattern || lower.includes(pattern)) {
      return true;
    }
  }
  return false;
}

/**
 * Sorts actions with screen positions using a simple nearest-neighbor route
 * starting from top-left so the sweeper glides naturally across the desktop.
 */
function orderActionsAlongPath(actions: SweepAction[]): SweepAction[] {
  const withPos = actions.filter((a) => a.iconPos !== undefined);
  const withoutPos = actions.filter((a) => a.iconPos === undefined);
  if (withPos.length <= 1) return [...withPos, ...withoutPos];

  const remaining = [...withPos];
  const ordered: SweepAction[] = [];
  let curX = 0;
  let curY = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const pos = remaining[i].iconPos!;
      const dx = pos.x - curX;
      const dy = pos.y - curY;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [next] = remaining.splice(bestIdx, 1);
    ordered.push(next);
    curX = next.iconPos!.x;
    curY = next.iconPos!.y;
  }

  return [...ordered, ...withoutPos];
}

export async function readDirectoryEntries(rootDir: string): Promise<{
  entries: FileEntryMeta[];
  skippedCount: number;
}> {
  const dirents = await fs.readdir(rootDir, { withFileTypes: true });
  const entries: FileEntryMeta[] = [];
  let skippedCount = 0;

  for (const dirent of dirents) {
    if (dirent.isSymbolicLink()) {
      skippedCount++;
      continue;
    }
    if (PROTECTED_NAMES.has(dirent.name.toLowerCase())) {
      skippedCount++;
      continue;
    }

    const fullPath = path.join(rootDir, dirent.name);
    try {
      const stat = await fs.lstat(fullPath);
      if (stat.isSymbolicLink()) {
        skippedCount++;
        continue;
      }
      entries.push({
        fullPath,
        name: dirent.name,
        isDirectory: stat.isDirectory(),
        sizeBytes: stat.isDirectory() ? 0 : stat.size,
        mtimeMs: stat.mtimeMs,
        birthtimeMs: stat.birthtimeMs,
        // Small files can be stored without any blocks of their own, so they don't tell us anything
        isOnlineOnly: !stat.isDirectory() && stat.size > 4096 && stat.blocks === 0
      });
    } catch {
      skippedCount++;
    }
  }

  return { entries, skippedCount };
}

export interface ScanOptions {
  rootDir: string;
  isSandbox: boolean;
  settings: SweepSettings;
  iconPoints?: DesktopIconPoint[];
  nowMs?: number;
}

export async function scanDesktop(options: ScanOptions): Promise<SweepPlan> {
  const { rootDir, isSandbox, settings, iconPoints = [], nowMs = Date.now() } = options;
  const scanId = `scan-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  const { entries: rawEntries, skippedCount: initialSkipped } =
    await readDirectoryEntries(rootDir);

  let skippedCount = initialSkipped;
  const entries: FileEntryMeta[] = [];
  for (const entry of rawEntries) {
    if (matchesIgnorePattern(entry.name, settings.ignorePatterns)) {
      skippedCount++;
      continue;
    }
    entries.push(entry);
  }

  // Build lookup map for real or sandbox desktop icon screen positions
  const byFullPath = new Map<string, DesktopIconPoint>();
  const byFileName = new Map<string, DesktopIconPoint>();
  for (const pt of iconPoints) {
    byFullPath.set(path.resolve(pt.filePath).toLowerCase(), pt);
    byFileName.set(pt.fileName.toLowerCase(), pt);
  }

  const findIconPos = (entry: FileEntryMeta): { x: number; y: number } | undefined => {
    const exact = byFullPath.get(path.resolve(entry.fullPath).toLowerCase());
    if (exact) return { x: exact.x, y: exact.y };
    const byName = byFileName.get(entry.name.toLowerCase());
    if (byName) return { x: byName.x, y: byName.y };
    return undefined;
  };

  const actions: SweepAction[] = [];
  const claimedPaths = new Set<string>();
  const categoryFolderNames = new Set(
    settings.customRules.map((r) => sanitizeFolderName(r.category).toLowerCase())
  );
  if (settings.moveUnsureToReview) {
    categoryFolderNames.add(
      sanitizeFolderName(settings.reviewFolderName || 'For Review').toLowerCase()
    );
  }

  // 1) Duplicate detection (highest priority)
  const dupGroups = await findDuplicateGroups(entries);
  for (const group of dupGroups) {
    for (const dup of group.duplicates) {
      claimedPaths.add(dup.fullPath.toLowerCase());
      actions.push({
        id: `act-${crypto.randomBytes(4).toString('hex')}`,
        kind: 'duplicate',
        sourcePath: dup.fullPath,
        fileName: dup.name,
        isDirectory: false,
        reason: `Copy of ${group.keeper.name}`,
        sizeBytes: dup.sizeBytes,
        selected: true,
        duplicateGroupId: group.groupId,
        keptOriginalPath: group.keeper.fullPath,
        iconPos: findIconPos(dup)
      });
    }
  }

  const reservedTargets = new Set<string>();

  // 2) Trash suggestions (review-first: unchecked by default for safety)
  for (const entry of entries) {
    if (claimedPaths.has(entry.fullPath.toLowerCase())) continue;
    if (entry.isDirectory && categoryFolderNames.has(entry.name.toLowerCase())) {
      continue;
    }
    const suggestion = await evaluateTrashSuggestion(entry, settings, nowMs);
    if (suggestion) {
      claimedPaths.add(entry.fullPath.toLowerCase());
      // For real non-empty files (e.g. large videos, old installers, old screenshots),
      // also compute their sort destination so leaving them unchecked still tidies them into folders!
      const fallbackSort =
        !entry.isDirectory && entry.sizeBytes > 0
          ? planSortTarget(entry, rootDir, settings, reservedTargets)
          : null;
      actions.push({
        id: `act-${crypto.randomBytes(4).toString('hex')}`,
        kind: 'trash-suggestion',
        sourcePath: entry.fullPath,
        fileName: entry.name,
        isDirectory: entry.isDirectory,
        ...(fallbackSort
          ? {
              targetPath: fallbackSort.targetPath,
              category: fallbackSort.category
            }
          : {}),
        reason: suggestion.reason,
        sizeBytes: entry.sizeBytes,
        selected: false,
        iconPos: findIconPos(entry)
      });
    }
  }

  // 3) Smart sorting for remaining files
  for (const entry of entries) {
    if (claimedPaths.has(entry.fullPath.toLowerCase())) continue;
    if (entry.isDirectory && settings.ignoreExistingFolders) continue;

    const planned = planSortTarget(entry, rootDir, settings, reservedTargets);
    if (planned) {
      claimedPaths.add(entry.fullPath.toLowerCase());
      actions.push({
        id: `act-${crypto.randomBytes(4).toString('hex')}`,
        kind: 'sort',
        sourcePath: entry.fullPath,
        fileName: entry.name,
        isDirectory: false,
        targetPath: planned.targetPath,
        category: planned.category,
        reason: planned.isFallback
          ? `Unfamiliar type, goes in ${planned.category}`
          : `Goes in ${planned.category}`,
        sizeBytes: entry.sizeBytes,
        selected: true,
        iconPos: findIconPos(entry)
      });
    }
  }

  const orderedActions = orderActionsAlongPath(actions);

  return {
    scanId,
    rootDir,
    isSandbox,
    scannedAt: new Date(nowMs).toISOString(),
    totalEntries: rawEntries.length,
    skippedCount,
    actions: orderedActions,
    reclaimableBytes: getReclaimableBytes(orderedActions),
    usedRealIconCoords: !isSandbox && iconPoints.length > 0
  };
}
