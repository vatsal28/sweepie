import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/config';
import { getNextDue } from '../src/core/reminders';
import type { OverlayCommand, Reminder, SweepSettings } from '../src/core/types';
import { startReminders } from '../src/main/reminders';

type AnswerHandler = (event: unknown, id: string, answer: 'done' | 'later') => void;
const ipc = vi.hoisted(() => ({ answer: undefined as unknown as AnswerHandler }));
vi.mock('electron', () => ({
  ipcMain: { on: (_channel: string, handler: AnswerHandler) => (ipc.answer = handler) }
}));

const MINUTE = 60_000;
const every = (minutes: number, id = 'water'): Reminder => ({
  id,
  text: id,
  isOn: true,
  when: { kind: 'every', minutes }
});
const daily = (time: string): Reminder => ({
  id: 'walk',
  text: 'walk',
  isOn: true,
  when: { kind: 'daily', time }
});

it('finds the next time a daily reminder comes round', () => {
  const at = (day: number, hours: number, minutes = 0) =>
    new Date(2026, 0, day, hours, minutes).getTime();
  expect(getNextDue(daily('15:30'), at(5, 9))).toBe(at(5, 15, 30));
  expect(getNextDue(daily('15:30'), at(5, 15, 30))).toBe(at(6, 15, 30));
});

describe('while Sweepie runs', () => {
  let onScreen: string | undefined;
  let busy = false;
  let app: ReturnType<typeof startReminders>;

  const use = (reminders: Reminder[], patch: Partial<SweepSettings> = {}) =>
    app.useSettings({ ...DEFAULT_SETTINGS, onboardingDone: true, reminders, ...patch });
  const pass = (minutes: number) => vi.advanceTimersByTime(minutes * MINUTE);
  const answer = (id: string, choice: 'done' | 'later') => ipc.answer({}, id, choice);

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 0, 5, 9) });
    onScreen = undefined;
    busy = false;
    app = startReminders({
      sendToOverlay: (cmd: OverlayCommand) => (onScreen = cmd.reminder?.id),
      isBusy: () => busy
    });
  });
  afterEach(() => {
    app.dispose();
    vi.useRealTimers();
  });

  it('stays until answered and counts from the answer', () => {
    use([every(30)]);
    pass(29);
    expect(onScreen).toBeUndefined();
    pass(1);
    expect(onScreen).toBe('water');
    pass(45);
    expect(onScreen).toBe('water');
    answer('water', 'done');
    expect(onScreen).toBeUndefined();
    pass(29);
    expect(onScreen).toBeUndefined();
    pass(1);
    expect(onScreen).toBe('water');
  });

  it('comes back ten minutes after you put it off', () => {
    use([daily('09:05')]);
    pass(5);
    answer('walk', 'later');
    pass(9);
    expect(onScreen).toBeUndefined();
    pass(1);
    expect(onScreen).toBe('walk');
  });

  it('shows one at a time', () => {
    use([every(30, 'stretch'), every(20)]);
    pass(40);
    expect(onScreen).toBe('water');
    answer('water', 'done');
    expect(onScreen).toBe('stretch');
  });

  it('shows once after the computer has been asleep', () => {
    use([every(30)]);
    vi.setSystemTime(new Date(2026, 0, 5, 17));
    pass(1);
    expect(onScreen).toBe('water');
    answer('water', 'done');
    expect(onScreen).toBeUndefined();
  });

  it('keeps timing when some other setting changes', () => {
    use([every(30)]);
    pass(20);
    use([every(30)], { soundEnabled: false });
    pass(10);
    expect(onScreen).toBe('water');
  });

  it('waits for a sweep to finish, and says nothing in quiet mode or the welcome', () => {
    use([every(30)]);
    busy = true;
    pass(31);
    expect(onScreen).toBeUndefined();
    busy = false;
    pass(1);
    expect(onScreen).toBe('water');
    use([every(30)], { quietMode: true });
    expect(onScreen).toBeUndefined();
    use([every(30)], { onboardingDone: false });
    expect(onScreen).toBeUndefined();
  });

  it('goes away when you switch it off or change when it comes', () => {
    use([every(30)]);
    pass(30);
    use([{ ...every(30), isOn: false }]);
    expect(onScreen).toBeUndefined();
    use([every(30)]);
    pass(30);
    expect(onScreen).toBe('water');
    use([every(60)]);
    expect(onScreen).toBeUndefined();
  });
});
