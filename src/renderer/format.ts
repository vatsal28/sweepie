import { getReclaimableBytes, willBeSorted } from '../core/planSummary';
import type { SweepPlan, SweepSettings } from '../core/types';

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

/** Everything a sweep would act on, including unchecked suggestions that will be sorted. */
export function countSweepable(plan: SweepPlan, settings: SweepSettings): number {
  return plan.actions.filter((a) => a.selected || willBeSorted(a, settings)).length;
}
