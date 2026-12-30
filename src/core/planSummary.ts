import type { SweepAction, SweepSettings } from './types';

/** Bytes that would go to the Trash if these actions were swept as currently checked. */
export function getReclaimableBytes(actions: SweepAction[]): number {
  return actions
    .filter((a) => a.selected && a.kind !== 'sort')
    .reduce((sum, a) => sum + a.sizeBytes, 0);
}

/** Unchecked Trash suggestions are still filed away when that setting is on. */
export function willBeSorted(action: SweepAction, settings: SweepSettings): boolean {
  if (action.kind === 'sort') return action.selected;
  return (
    action.kind === 'trash-suggestion' &&
    !action.selected &&
    settings.sortUncheckedTrashSuggestions &&
    !action.isDirectory &&
    Boolean(action.targetPath)
  );
}
