import { getReclaimableBytes, willBeSorted } from '../core/planSummary';
import type { Reminder, SweepPlan, SweepSettings, UndoSession } from '../core/types';

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  const units = ['bytes', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value < 10 && unit > 0 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

export function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** "Every 30 minutes", "Every hour" or "Every day at 9:00 AM". */
export function describeSchedule(when: Reminder['when']): string {
  if (when.kind === 'daily') {
    const [hours, minutes] = when.time.split(':').map(Number);
    const time = new Date(2000, 0, 1, hours, minutes);
    return `Every day at ${time.toLocaleTimeString(window.sweepie.locale, { timeStyle: 'short' })}`;
  }
  const [count, unit] =
    when.minutes % 60 === 0 ? [when.minutes / 60, 'hour'] : [when.minutes, 'minute'];
  return count === 1 ? `Every ${unit}` : `Every ${countOf(count, unit)}`;
}

/** Drops the "Error invoking remote method" wrapper Electron puts around main process errors. */
export function errorText(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '');
}

/** "3 files into folders, 1 to the Trash (2.0 MB)", or an empty string if nothing would happen. */
export function describeSweep(plan: SweepPlan, settings: SweepSettings, trashName: string): string {
  const toFolders = plan.actions.filter((a) => willBeSorted(a, settings)).length;
  const toTrash = plan.actions.filter((a) => a.selected && a.kind !== 'sort').length;
  return [
    toFolders > 0 && `${countOf(toFolders, 'file')} into folders`,
    toTrash > 0 &&
      `${toTrash} to the ${trashName} (${formatBytes(getReclaimableBytes(plan.actions))})`
  ]
    .filter(Boolean)
    .join(', ');
}

/** Names what a sweep had to leave behind, or an empty string if it moved everything. */
export function describeFailures({ records }: UndoSession, isWindows: boolean): string {
  const failed = records.filter((r) => r.status === 'failed');
  if (failed.length === 0) return '';
  const isOne = failed.length === 1;
  const name = failed[0].sourcePath.split(/[\\/]/).pop();
  const what = isOne ? `“${name}” couldn’t be moved.` : `${failed.length} files couldn’t be moved.`;
  // Windows won't move a file while an app has it open
  const hint = isOne
    ? 'If it’s open in another app, close it and sweep again.'
    : 'If any are open in another app, close them and sweep again.';
  return isWindows ? `${what} ${hint}` : what;
}

/** Everything a sweep would act on, including unchecked suggestions that will be sorted. */
export function countSweepable(plan: SweepPlan, settings: SweepSettings): number {
  return plan.actions.filter((a) => a.selected || willBeSorted(a, settings)).length;
}
