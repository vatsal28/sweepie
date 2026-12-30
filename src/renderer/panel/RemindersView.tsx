import React, { useEffect, useRef, useState } from 'react';
import type { Reminder, SweepSettings } from '../../core/types';
import { describeSchedule } from '../format';
import { AnswerButtons, buttonLabel } from '../platform';
import { Group } from './controls';

const INTERVALS = [15, 20, 30, 45, 60, 90, 120, 180, 240];
const DAILY = 'daily';

interface ReminderSheetProps {
  /** Missing when adding a new one. */
  reminder?: Reminder;
  onSave: (reminder: Reminder) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const ReminderSheet: React.FC<ReminderSheetProps> = ({ reminder, onSave, onDelete, onClose }) => {
  const sheet = useRef<HTMLDialogElement>(null);
  const when = reminder?.when ?? { kind: 'every', minutes: 60 };
  const [repeat, setRepeat] = useState(when.kind === 'daily' ? DAILY : String(when.minutes));
  const [problem, setProblem] = useState<string | null>(null);
  const intervals =
    when.kind === 'daily' || INTERVALS.includes(when.minutes)
      ? INTERVALS
      : [...INTERVALS, when.minutes].sort((a, b) => a - b);

  useEffect(() => sheet.current?.showModal(), []);

  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const text = String(fields.get('text')).trim();
    const time = String(fields.get('time') ?? '');
    if (!text) return setProblem('Say what to remind you about.');
    if (repeat === DAILY && !time) return setProblem('Choose a time.');
    onSave({
      id: reminder?.id ?? String(Date.now()),
      isOn: reminder?.isOn ?? true,
      text,
      when: repeat === DAILY ? { kind: 'daily', time } : { kind: 'every', minutes: Number(repeat) }
    });
    onClose();
  };

  return (
    <dialog
      ref={sheet}
      className="sheet"
      aria-label={reminder ? 'Edit reminder' : 'Add a reminder'}
      onClose={onClose}
    >
      <form onSubmit={save}>
        <label>
          <span>Remind me to</span>
          <input
            name="text"
            type="text"
            maxLength={80}
            placeholder="Stretch"
            defaultValue={reminder?.text}
            autoFocus
          />
        </label>
        <label>
          <span>Repeat</span>
          <select value={repeat} onChange={(e) => setRepeat(e.target.value)}>
            {intervals.map((minutes) => (
              <option key={minutes} value={minutes}>
                {describeSchedule({ kind: 'every', minutes })}
              </option>
            ))}
            <option value={DAILY}>Every day</option>
          </select>
        </label>
        {repeat === DAILY && (
          <label>
            <span>At</span>
            <input
              name="time"
              type="time"
              defaultValue={when.kind === 'daily' ? when.time : '09:00'}
            />
          </label>
        )}
        {problem && <p role="alert">{problem}</p>}
        <div className="sheet-buttons">
          {reminder && (
            <button
              type="button"
              className="btn sheet-delete"
              onClick={() => {
                onDelete(reminder.id);
                onClose();
              }}
            >
              Delete
            </button>
          )}
          <AnswerButtons>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-default">
              {reminder ? 'Save' : 'Add'}
            </button>
          </AnswerButtons>
        </div>
      </form>
    </dialog>
  );
};

interface RemindersViewProps {
  settings: SweepSettings;
  companionName: string;
  onChange: (reminders: Reminder[]) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  settings: { reminders, quietMode },
  companionName,
  onChange
}) => {
  const [editing, setEditing] = useState<Reminder | 'new' | null>(null);

  const save = (saved: Reminder) =>
    onChange(
      reminders.some((r) => r.id === saved.id)
        ? reminders.map((r) => (r.id === saved.id ? saved : r))
        : [...reminders, saved]
    );

  return (
    <>
      <Group
        note={
          quietMode
            ? 'Paused while quiet mode is on.'
            : `${companionName} comes over to remind you while Sweepie is open.`
        }
      >
        {reminders.map((reminder) => (
          <div key={reminder.id} className="form-row">
            <span className="form-label reminder-text">
              {reminder.text}
              <small>{describeSchedule(reminder.when)}</small>
            </span>
            <button
              type="button"
              className="btn"
              aria-label={`Edit ${reminder.text}`}
              onClick={() => setEditing(reminder)}
            >
              Edit
            </button>
            <input
              type="checkbox"
              role="switch"
              aria-label={reminder.text}
              checked={reminder.isOn}
              onChange={(e) => save({ ...reminder, isOn: e.target.checked })}
            />
          </div>
        ))}
        {reminders.length === 0 && (
          <div className="form-row">
            <span className="form-label">No reminders yet.</span>
          </div>
        )}
      </Group>
      <button type="button" className="btn" onClick={() => setEditing('new')}>
        {buttonLabel('Add Reminder')}
      </button>

      {editing && (
        <ReminderSheet
          reminder={editing === 'new' ? undefined : editing}
          onSave={save}
          onDelete={(id) => onChange(reminders.filter((r) => r.id !== id))}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
};
