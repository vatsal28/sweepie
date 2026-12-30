import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  OverlayCommand,
  SweepAction,
  SweepPlan,
  SweepProgressEvent,
  UndoResult,
  UndoSession
} from '../src/core/types';
import { DEFAULT_SETTINGS } from '../src/core/config';
import type { AppWindows } from '../src/main/windows';

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const { handlers, paths } = vi.hoisted(() => ({
  handlers: new Map<string, Handler>(),
  paths: { desktop: '' }
}));

vi.mock('electron', () => {
  const register = (channel: string, handler: Handler) => handlers.set(channel, handler);
  return {
    app: { getPath: () => paths.desktop },
    ipcMain: { on: register, handle: register },
    screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } }) },
    shell: {}
  };
});

// Asking Finder where icons are would reach outside the test
vi.mock('../src/platform/desktopBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/platform/desktopBridge')>()),
  getDesktopIcons: async () => []
}));

const invoke = <T>(channel: string, ...args: unknown[]) =>
  handlers.get(`sweepie:${channel}`)!({}, ...args) as Promise<T>;

let home = '';
let historyDir = '';
let practiceDesktop = '';
let dispose = () => {};
let overlayCommands: OverlayCommand[] = [];
let progressEvents: SweepProgressEvent[] = [];
/** Runs right after a swept file lands, i.e. while the sweep is still going. */
let onSwept: (action: SweepAction) => void = () => {};
/** Sort actions only: trashing would use the real system Trash. */
let sorts: SweepAction[] = [];

const listDesktop = async () => (await fs.readdir(practiceDesktop)).sort();

beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-ipc-'));
  vi.spyOn(os, 'homedir').mockReturnValue(home);
  historyDir = path.join(home, '.sweepie', 'history');
  practiceDesktop = path.join(home, '.sweepie', 'sandbox-desktop');
  paths.desktop = path.join(home, 'Desktop');
  await fs.mkdir(paths.desktop);
  overlayCommands = [];
  progressEvents = [];
  onSwept = () => {};

  const { registerIpcHandlers } = await import('../src/main/ipc');
  const fakeWindow = (send: unknown) => ({ isDestroyed: () => false, webContents: { send } });
  const controller = registerIpcHandlers({
    overlay: fakeWindow((_channel: string, cmd: OverlayCommand) => {
      overlayCommands.push(cmd);
      if (cmd.type === 'start-sweep-step') {
        setTimeout(() => handlers.get('sweepie:arrived-at-icon')!({}, cmd.action!.id));
      }
      if (cmd.type === 'action-completed') onSwept(cmd.action!);
    }),
    panel: fakeWindow((channel: string, ev: SweepProgressEvent) => {
      if (channel === 'sweepie:sweep-progress') progressEvents.push(ev);
    })
  } as unknown as AppWindows);
  dispose = controller.dispose;

  await controller.resetSandbox();
  const plan = await invoke<SweepPlan>('scan-desktop');
  sorts = plan.actions.filter((a) => a.kind === 'sort');
  expect(sorts.length).toBeGreaterThan(4);
});

afterEach(async () => {
  dispose();
  vi.restoreAllMocks();
  await fs.rm(home, { recursive: true, force: true });
});

describe('undo while a sweep is running', () => {
  it('stops the sweep first, so no file is swept again afterwards', async () => {
    const before = await listDesktop();
    let undoing: Promise<UndoResult> | undefined;
    let sweptCount = 0;
    onSwept = () => {
      if (++sweptCount === 2) undoing = invoke('undo-last-sweep');
    };

    const session = await invoke<UndoSession>('execute-sweep', sorts);
    const result = await undoing!;

    expect(session.records).toHaveLength(2);
    expect(result.restoredCount).toBe(2);
    expect(await listDesktop()).toEqual(before);
    const journal = await invoke<UndoSession[]>('list-history');
    expect(journal).toHaveLength(1);
    expect(journal[0].undoneAt).toBeTruthy();
  }, 20_000);

  it('also stops a sweep that had taken over from an earlier one', async () => {
    const [firstFile, ...rest] = sorts;
    let secondSweep: Promise<UndoSession> | undefined;
    let undoing: Promise<UndoResult> | undefined;
    onSwept = (action) => {
      if (action.id === firstFile.id) secondSweep = invoke('execute-sweep', rest.slice(1));
      if (action.id === rest[2].id) undoing = invoke('undo-last-sweep');
    };

    await invoke('execute-sweep', [firstFile, rest[0]]);
    const session = await secondSweep!;
    await undoing!;

    expect(session.records).toHaveLength(2);
    expect(await listDesktop()).toEqual(expect.arrayContaining(rest.map((a) => a.fileName)));
    const undone = (await invoke<UndoSession[]>('list-history')).find(
      (s) => s.sessionId === session.sessionId
    );
    expect(undone?.undoneAt).toBeTruthy();
  }, 20_000);
});

it('frees the companion and dashboard when a sweep fails', async () => {
  await fs.writeFile(historyDir, 'a file where the history folder should be');

  await expect(invoke('execute-sweep', sorts)).rejects.toThrow(/undo history/i);

  expect(overlayCommands.at(-1)?.type).toBe('reset-idle');
  expect(overlayCommands.at(-1)?.summaryText).toMatch(/undo history/i);
  expect(progressEvents.at(-1)?.phase).toBe('cancelled');

  await fs.rm(historyDir);
  const session = await invoke<UndoSession>('execute-sweep', sorts.slice(1, 2));
  expect(session.records[0].status).toBe('moved');
}, 20_000);

it('does not claim a full undo when a trashed file could not be restored', async () => {
  await fs.mkdir(historyDir, { recursive: true });
  const session: UndoSession = {
    sessionId: 'sweep-1',
    rootDir: practiceDesktop,
    isSandbox: true,
    executedAt: new Date().toISOString(),
    createdDirs: [],
    records: [
      {
        actionId: 'act-1',
        kind: 'duplicate',
        sourcePath: path.join(practiceDesktop, `sweepie-test-${Date.now()}.pdf`),
        status: 'trashed'
      }
    ]
  };
  await fs.writeFile(path.join(historyDir, 'sweep-1.json'), JSON.stringify(session));

  await invoke('undo-last-sweep');

  const done = overlayCommands.find((c) => c.type === 'undo-completed');
  expect(done?.summaryText).toMatch(/1 file may still be in the (Trash|Recycle Bin)/);
  expect(done?.success).toBe(false);
}, 30_000);

describe('showing a new file being put away', () => {
  it('works while automatic sorting is off, and leaves it off', async () => {
    const folder = await invoke<string | null>('demonstrate-new-file');

    expect(folder).toBe('Documents');
    const sorted = await fs.readdir(path.join(practiceDesktop, 'Documents'));
    expect(sorted).toEqual([expect.stringMatching(/^Vacation.Plans\.pdf$/)]);
    expect(await invoke('get-settings')).toMatchObject({ autoSortNewFiles: false });
    expect(await fs.readdir(paths.desktop)).toEqual([]);
  }, 20_000);

  it('refuses to touch the real Desktop', async () => {
    await invoke('save-settings', { ...DEFAULT_SETTINGS, mode: 'real' });
    await expect(invoke('demonstrate-new-file')).rejects.toThrow(/practice files/);
    expect(await fs.readdir(paths.desktop)).toEqual([]);
  });

  it('does not mistake old files for new ones when skipped halfway', async () => {
    const oldFile = path.join(paths.desktop, 'Tax Return.pdf');
    await fs.writeFile(oldFile, 'old');
    let skipping: Promise<unknown> | undefined;
    onSwept = () => {
      void invoke('cancel-sweep');
      skipping = invoke('save-settings', {
        ...DEFAULT_SETTINGS,
        mode: 'real',
        autoSortNewFiles: true
      });
    };

    await invoke('demonstrate-new-file');
    await skipping;
    await new Promise((resolve) => setTimeout(resolve, 2700));
    await fs.appendFile(oldFile, ', edited');
    await new Promise((resolve) => setTimeout(resolve, 4500));

    expect(await fs.readdir(paths.desktop)).toEqual(['Tax Return.pdf']);
  }, 30_000);
});
