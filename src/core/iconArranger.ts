import fs from 'node:fs/promises';
import { isShortcutFile } from './sorter';
import type { DesktopIconPoint, SavedIconPosition } from './types';

export interface ArrangeLayoutOptions {
  icons: DesktopIconPoint[];
  workAreaHeightPx: number;
  defaultOriginX?: number;
  defaultOriginY?: number;
  minOriginX?: number;
  minOriginY?: number;
  isDirectoryLookup?: (filePath: string) => Promise<boolean>;
}

interface ClassifiedIcon {
  icon: DesktopIconPoint;
  groupOrder: number;
}

function isSystemShellIcon(filePath: string): boolean {
  return filePath.startsWith('::{') || filePath.startsWith('/Volumes/');
}

async function defaultIsDirectory(filePath: string): Promise<boolean> {
  if (isSystemShellIcon(filePath)) return false;
  try {
    const st = await fs.stat(filePath);
    return st.isDirectory();
  } catch {
    return false;
  }
}

/**
 * Arranges remaining desktop icons into crisp, top-to-bottom left-aligned columns:
 *   0: System icons (e.g. Recycle Bin at top-left)
 *   1: Folders (alphabetical — category folders & user folders together)
 *   2: App shortcuts (.lnk / .url, alphabetical)
 *   3: Remaining files (alphabetical)
 *
 * Uses Windows's native IFolderView::GetSpacing (cx, cy) so icons snap
 * cleanly to the user's exact desktop grid and DPI scaling.
 */
export async function computeNeatIconLayout(
  options: ArrangeLayoutOptions
): Promise<SavedIconPosition[]> {
  const {
    icons,
    workAreaHeightPx,
    defaultOriginX = 20,
    defaultOriginY = 2,
    minOriginX = 0,
    minOriginY = 0,
    isDirectoryLookup = defaultIsDirectory
  } = options;

  if (icons.length === 0) return [];

  const classified: ClassifiedIcon[] = [];
  for (const icon of icons) {
    let groupOrder = 3;
    if (isSystemShellIcon(icon.filePath)) {
      groupOrder = 0;
    } else if (isShortcutFile(icon.fileName)) {
      groupOrder = 2;
    } else if (await isDirectoryLookup(icon.filePath)) {
      groupOrder = 1;
    }
    classified.push({ icon, groupOrder });
  }

  classified.sort((a, b) => {
    if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
    return a.icon.fileName.localeCompare(b.icon.fileName, undefined, {
      numeric: true,
      sensitivity: 'base'
    });
  });

  // Determine exact grid cell spacing & top-left origin from native metrics
  const spacingX =
    icons.find((i) => typeof i.spacingX === 'number' && i.spacingX > 20)?.spacingX ?? 112;
  const spacingY =
    icons.find((i) => typeof i.spacingY === 'number' && i.spacingY > 20)?.spacingY ?? 156;

  const validRawX = icons
    .map((i) => i.rawX ?? i.x)
    .filter((v) => Number.isFinite(v) && v >= minOriginX && v < minOriginX + spacingX);
  const validRawY = icons
    .map((i) => i.rawY ?? i.y)
    .filter((v) => Number.isFinite(v) && v >= minOriginY && v < minOriginY + spacingY);

  const originX = Math.max(
    minOriginX,
    validRawX.length > 0 ? Math.min(...validRawX) : defaultOriginX
  );
  const originY = Math.max(
    minOriginY,
    validRawY.length > 0 ? Math.min(...validRawY) : defaultOriginY
  );

  const usableHeight = Math.max(spacingY * 4, workAreaHeightPx - originY - 20);
  const maxRows = Math.max(4, Math.floor(usableHeight / spacingY));

  return classified.map((entry, idx) => {
    const col = Math.floor(idx / maxRows);
    const row = idx % maxRows;
    return {
      filePath: entry.icon.filePath,
      rawX: originX + col * spacingX,
      rawY: originY + row * spacingY
    };
  });
}
