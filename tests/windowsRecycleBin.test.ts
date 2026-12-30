import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { restoreFromWindowsRecycleBin, trashWindowsItem } from '../src/platform/windowsIcons';

/** Deletes a file the way Explorer does. */
async function recycle(filePath: string): Promise<void> {
  const script =
    'Add-Type -AssemblyName Microsoft.VisualBasic; ' +
    "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:TARGET, 'OnlyErrorDialogs', 'SendToRecycleBin')";
  await promisify(execFile)('powershell.exe', ['-NoProfile', '-Command', script], {
    env: { ...process.env, TARGET: filePath }
  });
}

// Uses the PC's real Recycle Bin, so it only runs on Windows
describe.runIf(process.platform === 'win32')('undo from the Recycle Bin', () => {
  let desktop: string;

  beforeEach(async () => {
    desktop = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-bin-'));
  });
  afterEach(() => fs.rm(desktop, { recursive: true, force: true }));

  const trash = async (name: string, content: string) => {
    const sourcePath = path.join(desktop, name);
    await fs.writeFile(sourcePath, content);
    return { sourcePath, ...(await trashWindowsItem(sourcePath, recycle)) };
  };

  it('brings back several files at once, whatever language their names are in', async () => {
    const names = ['Café menu.pdf', '履歴書.docx', 'plain.txt', 'party 🎉.png'];
    const items = [];
    for (const name of names) items.push(await trash(name, `contents of ${name}`));
    expect(await fs.readdir(desktop)).toEqual([]);

    const result = await restoreFromWindowsRecycleBin(
      items.map((item) => item.sourcePath),
      items
    );

    expect(result).toMatchObject({ notFound: [], errors: [] });
    expect((await fs.readdir(desktop)).sort()).toEqual([...names].sort());
    for (const { sourcePath, trashedPath } of items) {
      const name = path.basename(sourcePath);
      expect(await fs.readFile(sourcePath, 'utf8')).toBe(`contents of ${name}`);
      // Otherwise the Recycle Bin would go on listing a file that isn't there
      const listing = path.join(path.dirname(trashedPath!), path.basename(trashedPath!).replace('$R', '$I'));
      await expect(fs.access(listing)).rejects.toThrow();
    }
  }, 60_000);

  it('brings back the file the sweep took, not one deleted later under the same name', async () => {
    const swept = await trash('Resume.pdf', 'swept');
    await trash('Resume.pdf', 'deleted by hand later');

    const result = await restoreFromWindowsRecycleBin([swept.sourcePath], [swept]);

    expect(result.restored).toEqual([swept.sourcePath]);
    expect(await fs.readFile(swept.sourcePath, 'utf8')).toBe('swept');
  }, 60_000);
});
