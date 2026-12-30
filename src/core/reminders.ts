import type { Reminder } from './types';

const MINUTE = 60_000;
export const SNOOZE_MINUTES = 10;

export type ReminderAnswer = 'done' | 'later';

/** When a reminder should next appear, counting from `after`. */
export function getNextDue({ when }: Reminder, after: number): number {
  if (when.kind === 'every') return after + when.minutes * MINUTE;
  const [hours, minutes] = when.time.split(':').map(Number);
  const next = new Date(after);
  next.setHours(hours, minutes, 0, 0);
  if (next.getTime() <= after) next.setDate(next.getDate() + 1);
  return next.getTime();
}

/**
 * Keeps track of when each reminder is due. It compares clock times rather than running timers, so
 * a reminder that comes due while the computer sleeps appears once when it wakes.
 */
export class ReminderClock {
  private readonly due = new Map<string, { schedule: string; at: number }>();

  /** The reminder that has been due longest. Also starts timing new, changed and switched-on ones. */
  findDue(reminders: Reminder[], now: number): Reminder | undefined {
    const active = reminders.filter((reminder) => reminder.isOn);
    for (const id of this.due.keys()) {
      if (!active.some((reminder) => reminder.id === id)) this.due.delete(id);
    }
    for (const reminder of active) {
      const schedule = JSON.stringify(reminder.when);
      if (this.due.get(reminder.id)?.schedule === schedule) continue;
      this.due.set(reminder.id, { schedule, at: getNextDue(reminder, now) });
    }
    const dueAt = (reminder: Reminder) => this.due.get(reminder.id)!.at;
    return active.filter((r) => dueAt(r) <= now).sort((a, b) => dueAt(a) - dueAt(b))[0];
  }

  /** Counts from the answer, so a reminder you left waiting doesn't come straight back. */
  answer(reminder: Reminder, answer: ReminderAnswer, now: number): void {
    this.due.set(reminder.id, {
      schedule: JSON.stringify(reminder.when),
      at: answer === 'later' ? now + SNOOZE_MINUTES * MINUTE : getNextDue(reminder, now)
    });
  }
}
