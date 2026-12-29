import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { OverlayCommand, SweepPlan, UndoResult, UndoSession } from '../src/core/types';
import type { AppWindows } from '../src/main/windows';

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const { handlers } = vi.hoisted(() => ({ handlers: new Map<string, Handler>() }));

vi.mock('electron', () => {
  const register = (channel: string, handler: Handler) => handlers.set(channel, handler);
  return {
    app: { getPath: () => '' },
    ipcMain: { on: register, handle: register },
    screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } }) },
    shell: {}
  };
});

const invoke = <T>(channel: string, ...args: unknown[]) =>
  handlers.get(`sweepie:${channel}`)!({}, ...args) as Promise<T>;

let home = '';
let dispose = () => {};

beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'sweepie-ipc-'));
  vi.spyOn(os, 'homedir').mockReturnValue(home);
});

afterEach(async () => {
  dispose();
  vi.restoreAllMocks();
  await fs.rm(home, { recursive: true, force: true });
});

it('stops a running sweep before undoing it, so no file is swept again afterwards', async () => {
  const { registerIpcHandlers } = await import('../src/main/ipc');
  let sweptCount = 0;
  let undoing: Promise<UndoResult> | undefined;

  const overlaySend = (_channel: string, cmd: OverlayCommand) => {
    if (cmd.type === 'start-sweep-step') {
      setTimeout(() => handlers.get('sweepie:arrived-at-icon')!({}, cmd.action!.id));
    }
    if (cmd.type === 'action-completed' && ++sweptCount === 2) {
      undoing = invoke<UndoResult>('undo-last-sweep');
    }
  };
  const fakeWindow = (send: unknown) => ({ isDestroyed: () => false, webContents: { send } });
  const controller = registerIpcHandlers({
    overlay: fakeWindow(overlaySend),
    panel: fakeWindow(() => {})
  } as unknown as AppWindows);
  dispose = controller.dispose;

  const practiceDesktop = path.join(home, '.sweepie', 'sandbox-desktop');
  await controller.resetSandbox();
  const before = (await fs.readdir(practiceDesktop)).sort();

  // Sort actions only: trashing would use the real system Trash
  const plan = await invoke<SweepPlan>('scan-desktop');
  const sorts = plan.actions.filter((a) => a.kind === 'sort');
  expect(sorts.length).toBeGreaterThan(3);

  const session = await invoke<UndoSession>('execute-sweep', sorts);
  const result = await undoing!;

  expect(session.records).toHaveLength(2);
  expect(result.restoredCount).toBe(2);
  expect((await fs.readdir(practiceDesktop)).sort()).toEqual(before);
  const journal = await invoke<UndoSession[]>('list-history');
  expect(journal).toHaveLength(1);
  expect(journal[0].undoneAt).toBeTruthy();
}, 20_000);
