import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/config';
import { scanDesktop } from '../src/core/scanner';

let tempBase = '';

afterEach(async () => {
  await fs.rm(tempBase, { recursive: true, force: true });
});

describe('reclaimable space', () => {
  it('counts only files that would go to the Trash, not unticked suggestions', async () => {
    tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-reclaim-'));
    await fs.writeFile(path.join(tempBase, 'Lease.pdf'), 'same bytes');
    await fs.writeFile(path.join(tempBase, 'Lease (1).pdf'), 'same bytes');
    const installer = path.join(tempBase, 'Zoom.pkg');
    await fs.writeFile(installer, 'x'.repeat(5000));
    const old = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    await fs.utimes(installer, old, old);

    const plan = await scanDesktop({
      rootDir: tempBase,
      isSandbox: false,
      settings: DEFAULT_SETTINGS
    });

    expect(plan.actions.find((a) => a.fileName === 'Zoom.pkg')?.selected).toBe(false);
    expect(plan.reclaimableBytes).toBe('same bytes'.length);
  });
});
