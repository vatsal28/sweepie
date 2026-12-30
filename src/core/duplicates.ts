import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface FileEntryMeta {
  fullPath: string;
  name: string;
  isDirectory: boolean;
  sizeBytes: number;
  mtimeMs: number;
  birthtimeMs: number;
  /** Kept in OneDrive or iCloud and not on this computer, so reading it would download it. */
  isOnlineOnly?: boolean;
}

export interface DuplicateGroup {
  groupId: string;
  sha256: string;
  sizeBytes: number;
  keeper: FileEntryMeta;
  duplicates: FileEntryMeta[];
}

const COPY_NAME_PATTERN =
  /(\(\d+\)| - copy(\s*\(\d+\))?|_copy(\d+)?|\.copy)$/i;

export function hashFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function scoreKeeper(entry: FileEntryMeta): [number, number, number, string] {
  const base = path.basename(entry.name, path.extname(entry.name)).trim();
  const looksLikeCopy = COPY_NAME_PATTERN.test(base) ? 1 : 0;
  return [looksLikeCopy, entry.mtimeMs, entry.name.length, entry.name.toLowerCase()];
}

function compareEntriesForKeeper(a: FileEntryMeta, b: FileEntryMeta): number {
  const sa = scoreKeeper(a);
  const sb = scoreKeeper(b);
  for (let i = 0; i < sa.length; i++) {
    if (sa[i] < sb[i]) return -1;
    if (sa[i] > sb[i]) return 1;
  }
  return 0;
}

/**
 * Two-stage duplicate finder:
 * 1) Group non-empty regular files by exact byte size.
 * 2) Stream SHA-256 hashes only for size collisions.
 */
export async function findDuplicateGroups(
  entries: FileEntryMeta[]
): Promise<DuplicateGroup[]> {
  const bySize = new Map<number, FileEntryMeta[]>();

  for (const entry of entries) {
    if (entry.isDirectory || entry.sizeBytes <= 0 || entry.isOnlineOnly) continue;
    const bucket = bySize.get(entry.sizeBytes) ?? [];
    bucket.push(entry);
    bySize.set(entry.sizeBytes, bucket);
  }

  const groups: DuplicateGroup[] = [];

  for (const [sizeBytes, candidates] of bySize.entries()) {
    if (candidates.length < 2) continue;

    const byHash = new Map<string, FileEntryMeta[]>();
    for (const file of candidates) {
      try {
        const digest = await hashFileSha256(file.fullPath);
        const list = byHash.get(digest) ?? [];
        list.push(file);
        byHash.set(digest, list);
      } catch {
        // Ignore unreadable/locked files cleanly
      }
    }

    for (const [sha256, matches] of byHash.entries()) {
      if (matches.length < 2) continue;
      const sorted = [...matches].sort(compareEntriesForKeeper);
      const [keeper, ...duplicates] = sorted;
      groups.push({
        groupId: `dup-${sha256.slice(0, 10)}`,
        sha256,
        sizeBytes,
        keeper,
        duplicates
      });
    }
  }

  return groups;
}
