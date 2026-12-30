import React, { useState } from 'react';
import { StepFrame, type FrameProps } from './StepFrame';

type Answer = 'unasked' | 'asking' | 'allowed' | 'blocked';

interface AccessStepProps {
  frame: FrameProps;
  companionName: string;
  onNext: () => void;
}

/** Explains each macOS permission prompt before it appears. */
export const AccessStep: React.FC<AccessStepProps> = ({ frame, companionName, onNext }) => {
  const [desktop, setDesktop] = useState<Answer>('unasked');
  const [finder, setFinder] = useState<Answer>('unasked');

  const ask = async (kind: 'desktop' | 'finder', setAnswer: (answer: Answer) => void) => {
    setAnswer('asking');
    const allowed = await window.sweepie.requestAccess(kind).catch(() => false);
    setAnswer(allowed ? 'allowed' : 'blocked');
  };

  const hasDesktop = desktop === 'allowed';
  return (
    <StepFrame
      {...frame}
      title="Now for your own Desktop"
      body="macOS will ask you to confirm each of these."
      primary={{ label: 'Continue', disabled: !hasDesktop, onClick: onNext }}
      secondary={hasDesktop ? undefined : { label: 'Not Now', onClick: frame.onSkip }}
    >
      <div className="group-box">
        <AccessRow
          label="Your Desktop folder"
          hint="So Sweepie can put the files in it into folders."
          answer={desktop}
          onAsk={() => void ask('desktop', setDesktop)}
          onOpenSettings={() => void window.sweepie.openPrivacySettings('desktop')}
        />
        <AccessRow
          label="Finder (optional)"
          hint={`So ${companionName} can see where your icons are and walk to them.`}
          answer={finder}
          onAsk={() => void ask('finder', setFinder)}
          onOpenSettings={() => void window.sweepie.openPrivacySettings('finder')}
        />
      </div>
      {!hasDesktop && (
        <p className="group-note">
          Choose Not Now to stay with the practice files. You can switch to your own Desktop later.
        </p>
      )}
    </StepFrame>
  );
};

const AccessRow: React.FC<{
  label: string;
  hint: string;
  answer: Answer;
  onAsk: () => void;
  onOpenSettings: () => void;
}> = ({ label, hint, answer, onAsk, onOpenSettings }) => (
  <div className="form-row access-row">
    <span className="form-label">
      {label}
      <small>
        {answer === 'blocked' ? 'Not allowed yet. Turn it on in System Settings, then try again.' : hint}
      </small>
    </span>
    {answer === 'allowed' && <span className="form-unit">Allowed</span>}
    {answer === 'blocked' && (
      <button type="button" className="btn" onClick={onOpenSettings}>
        Open Settings
      </button>
    )}
    {answer !== 'allowed' && (
      <button type="button" className="btn" disabled={answer === 'asking'} onClick={onAsk}>
        {{ unasked: 'Allow…', asking: 'Waiting…', blocked: 'Try Again' }[answer]}
      </button>
    )}
  </div>
);
