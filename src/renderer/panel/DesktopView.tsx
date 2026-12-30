import React, { useMemo } from 'react';
import type { SweepAction, SweepPlan, SweepProgressEvent, SweepSettings } from '../../core/types';
import { willBeSorted } from '../../core/planSummary';
import { FileIcon, useFileIcons } from '../fileIcons';
import { describeSweep, formatBytes } from '../format';

interface FileGroup {
  key: string;
  title: string;
  note?: string;
  actions: SweepAction[];
}

/** Groups by where things will end up, which is what you check before pressing Sweep. */
function groupActions(actions: SweepAction[], trashName: string): FileGroup[] {
  const folders = new Map<string, SweepAction[]>();
  for (const action of actions) {
    if (action.kind !== 'sort') continue;
    const folder = action.category ?? 'Folders';
    folders.set(folder, [...(folders.get(folder) ?? []), action]);
  }
  return [
    {
      key: 'duplicate',
      title: 'Extra copies',
      note: `Go to the ${trashName}. The original stays.`,
      actions: actions.filter((a) => a.kind === 'duplicate')
    },
    ...[...folders].map(([folder, items]) => ({ key: `sort:${folder}`, title: folder, actions: items })),
    {
      key: 'trash-suggestion',
      title: 'Old or unused',
      note: `Check any you want in the ${trashName}.`,
      actions: actions.filter((a) => a.kind === 'trash-suggestion')
    }
  ].filter((group) => group.actions.length > 0);
}

const Checkbox: React.FC<{ state: boolean | 'mixed'; label: string }> = ({ state, label }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={state}
    aria-label={label}
    className="checkbox-btn"
  />
);

interface DesktopViewProps {
  plan: SweepPlan;
  settings: SweepSettings;
  trashName: string;
  busy: boolean;
  onSelect: (ids: string[], selected: boolean) => void;
}

export const DesktopView: React.FC<DesktopViewProps> = ({
  plan,
  settings,
  trashName,
  busy,
  onSelect
}) => {
  const groups = useMemo(() => groupActions(plan.actions, trashName), [plan.actions, trashName]);
  const paths = useMemo(() => plan.actions.map((a) => a.sourcePath), [plan.actions]);
  const iconFor = useFileIcons(paths, 'list');

  // Rows are not <label>s: those re-fire the click on the checkbox and toggle twice. The checkboxes
  // have no handler of their own because their clicks bubble up to the row.
  return (
    <div className="file-list" aria-busy={busy}>
      {groups.map((group) => {
        const checkedCount = group.actions.filter((a) => a.selected).length;
        const allChecked = checkedCount === group.actions.length;
        return (
          <section key={group.key} aria-label={group.title}>
            <header
              className="file-group-header"
              onClick={() => onSelect(group.actions.map((a) => a.id), !allChecked)}
            >
              <Checkbox
                state={allChecked ? true : checkedCount > 0 ? 'mixed' : false}
                label={`All in ${group.title}`}
              />
              <h2>{group.title}</h2>
              {group.note && <span>{group.note}</span>}
            </header>
            {group.actions.map((action) => (
              <div
                key={action.id}
                className={`action-row ${action.selected ? 'checked' : ''}`}
                onClick={() => onSelect([action.id], !action.selected)}
              >
                <Checkbox state={action.selected} label={action.fileName} />
                <FileIcon src={iconFor(action.sourcePath)} />
                <div className="action-body">
                  <div className="action-filename">{action.fileName}</div>
                  {action.kind !== 'sort' && (
                    <div className="action-reason">
                      {action.reason}
                      {willBeSorted(action, settings) && `. Goes in ${action.category} unless checked.`}
                    </div>
                  )}
                </div>
                <div className="action-size">
                  {action.isDirectory ? 'Folder' : formatBytes(action.sizeBytes)}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
};

interface SweepBarProps {
  plan: SweepPlan;
  settings: SweepSettings;
  trashName: string;
  sweeping: boolean;
  progress: SweepProgressEvent | null;
  onSweep: () => void;
}

export const SweepBar: React.FC<SweepBarProps> = ({
  plan,
  settings,
  trashName,
  sweeping,
  progress,
  onSweep
}) => {
  if (sweeping) {
    const total = progress?.total ?? 0;
    const position = Math.min((progress?.currentIndex ?? 0) + 1, total);
    return (
      <footer className="sweep-bar">
        <div className="sweep-progress">
          <progress value={progress?.currentIndex ?? 0} max={Math.max(1, total)} />
          <span>
            {progress?.action ? `${progress.action.fileName}, ${position} of ${total}` : 'Starting…'}
          </span>
        </div>
        <button type="button" className="btn" onClick={() => void window.sweepie.cancelSweep()}>
          Stop
        </button>
      </footer>
    );
  }

  const summary = describeSweep(plan, settings, trashName);
  return (
    <footer className="sweep-bar">
      <span className="sweep-summary">{summary || 'Nothing selected'}</span>
      <button
        type="button"
        className="btn btn-default"
        disabled={!summary}
        onClick={onSweep}
      >
        Sweep
      </button>
    </footer>
  );
};
