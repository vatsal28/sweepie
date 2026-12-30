import React, { useEffect, useMemo, useState } from 'react';
import { willBeSorted } from '../../core/planSummary';
import type { SweepPlan, SweepSettings, UndoSession } from '../../core/types';
import { FileIcon, useFileIcons } from '../fileIcons';
import { countOf, errorText } from '../format';
import { StepFrame, type FrameProps } from './StepFrame';

type Phase = 'ready' | 'sweeping' | 'swept' | 'undoing' | 'undone';

interface PracticeStepProps {
  frame: FrameProps;
  plan: SweepPlan;
  settings: SweepSettings;
  companionName: string;
  trashName: string;
  onNext: () => void;
}

/** Follows the sweep's own events, so it keeps up if Sweep or Undo is pressed on the companion. */
export const PracticeStep: React.FC<PracticeStepProps> = ({
  frame,
  plan,
  settings,
  companionName,
  trashName,
  onNext
}) => {
  const [phase, setPhase] = useState<Phase>('ready');
  const [session, setSession] = useState<UndoSession | null>(null);
  const [movedIds, setMovedIds] = useState<ReadonlySet<string>>(new Set());
  const [progress, setProgress] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const files = useMemo(
    () =>
      plan.actions
        .filter((a) => a.selected || willBeSorted(a, settings))
        .map((a) => ({
          id: a.id,
          name: a.fileName,
          path: a.sourcePath,
          destination: willBeSorted(a, settings) ? a.category : trashName
        })),
    [plan, settings, trashName]
  );
  const iconFor = useFileIcons(
    useMemo(() => files.map((file) => file.path), [files]),
    'list'
  );

  useEffect(() => {
    const unsubscribeProgress = window.sweepie.onSweepProgress((event) => {
      if (event.phase === 'finished' || event.phase === 'cancelled') {
        // It would ask to line up the icons next, which is one thing too many here
        window.sweepie.dismissArrangePrompt();
        const didMove = event.session?.records.some((r) => r.status !== 'failed');
        setSession(event.session ?? null);
        setPhase(didMove ? 'swept' : 'ready');
        return;
      }
      setPhase('sweeping');
      if (event.phase === 'starting') setMovedIds(new Set());
      if (!event.action) return;
      const { id, fileName } = event.action;
      if (event.phase === 'completed') setMovedIds((ids) => new Set(ids).add(id));
      else setProgress(`${fileName}, ${event.currentIndex + 1} of ${event.total}`);
    });
    const unsubscribeDesktop = window.sweepie.onDesktopChanged((event) => {
      if (event.reason === 'undo') setPhase('undone');
    });
    return () => {
      unsubscribeProgress();
      unsubscribeDesktop();
    };
  }, []);

  const sweep = async () => {
    setPhase('sweeping');
    setProgress('');
    setProblem(null);
    try {
      await window.sweepie.executeSweep(plan.actions);
    } catch (err) {
      setProblem(errorText(err));
      setPhase('ready');
    }
  };

  const undo = async () => {
    if (!session) return;
    setPhase('undoing');
    setProblem(null);
    try {
      const { trashedNoteCount, errors } = await window.sweepie.undoSession(session.sessionId);
      const missing = trashedNoteCount + errors.length;
      if (missing > 0) setProblem(`${countOf(missing, 'practice file')} couldn’t be put back.`);
      setPhase('undone');
    } catch (err) {
      setProblem(errorText(err));
      setPhase('swept');
    }
  };

  const busy = phase === 'sweeping' || phase === 'undoing';
  const movedCount = session?.records.filter((r) => r.status !== 'failed').length ?? 0;
  const text: Record<Phase, { title: string; body: string }> = {
    ready: {
      title: 'Try it on some made-up files',
      body: `They’re on the left of your screen. Press Sweep and watch ${companionName} put them away. Your own files aren’t touched.`
    },
    sweeping: { title: `${companionName} is on it`, body: progress || 'Starting…' },
    swept: {
      title: `${countOf(movedCount, 'file')} put away`,
      body: 'Sweepie remembers where everything was. Press Undo to see it all go back.'
    },
    undoing: { title: 'Putting everything back', body: 'One moment…' },
    undone: {
      title: 'Back where it was',
      body: `You can undo any sweep from History, as long as you haven’t emptied the ${trashName}.`
    }
  };

  const continueButton = { label: 'Continue', onClick: onNext };
  const primary = {
    ready: { label: 'Sweep', onClick: () => void sweep() },
    sweeping: { label: 'Sweep', disabled: true, onClick: () => undefined },
    swept: { label: 'Undo', onClick: () => void undo() },
    undoing: { label: 'Undo', disabled: true, onClick: () => undefined },
    undone: continueButton
  }[phase];

  return (
    <StepFrame
      {...frame}
      {...text[phase]}
      problem={problem}
      primary={primary}
      secondary={phase === 'swept' ? continueButton : undefined}
      onBack={busy ? undefined : frame.onBack}
      onSkip={() => {
        if (phase === 'sweeping') void window.sweepie.cancelSweep();
        frame.onSkip();
      }}
    >
      <ul className="practice-files">
        {files.map((file) => {
          const isAway = movedIds.has(file.id) && phase !== 'undone';
          return (
            <li key={file.id} className={isAway ? 'is-away' : undefined}>
              <FileIcon src={iconFor(file.path)} />
              <span>
                <span className="action-filename">{file.name}</span>
                <small>{isAway
                    ? `Moved to ${file.destination}`
                    : phase === 'undone'
                      ? 'Put back'
                      : 'Not moved yet'}</small>
              </span>
            </li>
          );
        })}
      </ul>
    </StepFrame>
  );
};
