import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadSettings } from '../src/core/config';

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-settings-'));
  file = path.join(dir, 'settings.json');
});
afterEach(() => fs.rm(dir, { recursive: true, force: true }));

it('offers the water reminder once, switched off, and not again after you delete it', async () => {
  await fs.writeFile(file, JSON.stringify({ mode: 'real' }));
  expect((await loadSettings(file)).reminders).toMatchObject([{ id: 'water', isOn: false }]);
  await fs.writeFile(file, JSON.stringify({ mode: 'real', reminders: [] }));
  expect((await loadSettings(file)).reminders).toEqual([]);
});

describe('who sees the welcome', () => {
  it('a new user does, with practice files and nothing automatic', async () => {
    expect(await loadSettings(file)).toMatchObject({
      onboardingDone: false,
      mode: 'sandbox',
      autoSortNewFiles: false
    });
  });

  it('someone who used Sweepie before it existed does not, and keeps automatic sorting', async () => {
    await fs.writeFile(file, JSON.stringify({ mode: 'real' }));
    expect(await loadSettings(file)).toMatchObject({
      onboardingDone: true,
      mode: 'real',
      autoSortNewFiles: true
    });
  });

  it('does not turn automatic sorting back on for someone who turned it off', async () => {
    await fs.writeFile(file, JSON.stringify({ mode: 'real', autoSortNewFiles: false }));
    expect((await loadSettings(file)).autoSortNewFiles).toBe(false);
  });

  it('someone who quit halfway sees it again', async () => {
    await fs.writeFile(file, JSON.stringify({ onboardingDone: false, activeCharacterId: 'neko' }));
    expect(await loadSettings(file)).toMatchObject({
      onboardingDone: false,
      activeCharacterId: 'neko',
      autoSortNewFiles: false
    });
  });
});
