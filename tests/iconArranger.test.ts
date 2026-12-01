import { describe, expect, it } from 'vitest';
import { computeNeatIconLayout } from '../src/core/iconArranger';
import type { DesktopIconPoint } from '../src/core/types';

describe('computeNeatIconLayout', () => {
  it('orders System -> Folders -> Shortcuts -> Files into neat columns using native grid spacing', async () => {
    const dirs = new Set(['C:\\Desktop\\Documents', 'C:\\Desktop\\Images']);
    const icons: DesktopIconPoint[] = [
      { filePath: 'C:\\Desktop\\notes.txt', fileName: 'notes.txt', x: 500, y: 400, rawX: 500, rawY: 400, spacingX: 115, spacingY: 163 },
      { filePath: 'C:\\Desktop\\Images', fileName: 'Images', x: 350, y: 300, rawX: 350, rawY: 300, spacingX: 115, spacingY: 163 },
      { filePath: 'C:\\Desktop\\App.lnk', fileName: 'App.lnk', x: 20, y: 316, rawX: 20, rawY: 316, spacingX: 115, spacingY: 163 },
      { filePath: '::{645FF040-5081-101B-9F08-00AA002F954E}', fileName: 'Recycle Bin', x: 21, y: 2, rawX: 21, rawY: 2, spacingX: 115, spacingY: 163 },
      { filePath: 'C:\\Desktop\\Documents', fileName: 'Documents', x: 600, y: 100, rawX: 600, rawY: 100, spacingX: 115, spacingY: 163 }
    ];

    // Height fits 4 rows per column (4 * 163 = 652 < 720)
    const layout = await computeNeatIconLayout({
      icons,
      workAreaHeightPx: 720,
      isDirectoryLookup: async (p) => dirs.has(p)
    });

    expect(layout.map((l) => l.filePath)).toEqual([
      '::{645FF040-5081-101B-9F08-00AA002F954E}',
      'C:\\Desktop\\Documents',
      'C:\\Desktop\\Images',
      'C:\\Desktop\\App.lnk',
      'C:\\Desktop\\notes.txt'
    ]);

    // First 4 icons in column 0, 5th icon wraps cleanly into column 1
    expect(layout[0]).toMatchObject({ rawX: 20, rawY: 2 });
    expect(layout[1]).toMatchObject({ rawX: 20, rawY: 165 });
    expect(layout[2]).toMatchObject({ rawX: 20, rawY: 328 });
    expect(layout[3]).toMatchObject({ rawX: 20, rawY: 491 });
    expect(layout[4]).toMatchObject({ rawX: 135, rawY: 2 });
  });
});
