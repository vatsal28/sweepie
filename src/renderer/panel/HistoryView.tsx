import React from 'react';
import type { UndoSession } from '../../core/types';

const describeDate = (date: string) =>
  new Date(date).toLocaleString(window.sweepie.locale, { dateStyle: 'medium', timeStyle: 'short' });

interface HistoryViewProps {
  history: UndoSession[];
  trashName: string;
  undoingId: string | null;
  onUndo: (sessionId: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  trashName,
  undoingId,
  onUndo
}) => {
  if (history.length === 0) {
    return (
      <div className="empty-state">
        <h2>No sweeps yet</h2>
        <p>Each sweep is listed here, and you can undo any of them.</p>
      </div>
    );
  }
  return (
    <div className="group-box history-list">
      {history.map((session) => {
        const moved = session.records.filter((r) => r.status === 'moved').length;
        const trashed = session.records.filter((r) => r.status === 'trashed').length;
        const details = [
          session.isSandbox && 'Practice',
          moved > 0 && `${moved} moved`,
          trashed > 0 && `${trashed} to the ${trashName}`
        ].filter(Boolean);
        return (
          <div key={session.sessionId} className="form-row history-row">
            <span className="form-label">
              {describeDate(session.executedAt)}
              <small>{details.join(', ')}</small>
            </span>
            {session.undoneAt ? (
              <span className="form-unit">Undone</span>
            ) : (
              <button
                type="button"
                className="btn"
                disabled={moved + trashed === 0 || undoingId !== null}
                onClick={() => onUndo(session.sessionId)}
              >
                {undoingId === session.sessionId ? 'Undoing…' : 'Undo'}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};
