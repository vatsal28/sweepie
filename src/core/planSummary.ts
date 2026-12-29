import type { SweepAction } from './types';

/** Bytes that would go to the Trash if these actions were swept as currently ticked. */
export function getReclaimableBytes(actions: SweepAction[]): number {
  return actions
    .filter((a) => a.selected && a.kind !== 'sort')
    .reduce((sum, a) => sum + a.sizeBytes, 0);
}
