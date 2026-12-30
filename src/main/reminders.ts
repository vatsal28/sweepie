import { ipcMain } from 'electron';
import { ReminderClock, type ReminderAnswer } from '../core/reminders';
import type { OverlayCommand, Reminder, SweepSettings } from '../core/types';

const CHECK_EVERY_MS = 5_000;

interface ReminderHost {
  sendToOverlay: (cmd: OverlayCommand) => void;
  /** New reminders wait for a sweep or undo to finish. */
  isBusy: () => boolean;
}

/** Has the companion bring each reminder when it is due, one at a time, until it is answered. */
export function startReminders({ sendToOverlay, isBusy }: ReminderHost): {
  useSettings: (settings: SweepSettings) => void;
  dispose: () => void;
} {
  const clock = new ReminderClock();
  let settings: SweepSettings | undefined;
  let shown: Reminder | undefined;

  const check = () => {
    if (!settings) return;
    const due = clock.findDue(settings.reminders, Date.now());
    const canShow =
      settings.onboardingDone && !settings.quietMode && (!isBusy() || due?.id === shown?.id);
    const next = canShow ? due : undefined;
    // Repeated while one is showing, in case the overlay was still loading the first time
    if (next || shown) sendToOverlay({ type: 'set-reminder', reminder: next });
    shown = next;
  };

  ipcMain.on('sweepie:answer-reminder', (_event, id: string, answer: ReminderAnswer) => {
    if (shown?.id === id) clock.answer(shown, answer, Date.now());
    check();
  });

  const timer = setInterval(check, CHECK_EVERY_MS);
  return {
    useSettings: (next) => {
      settings = next;
      check();
    },
    dispose: () => clearInterval(timer)
  };
}
