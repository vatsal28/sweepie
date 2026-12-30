import React, { useEffect, useRef, useState } from 'react';
import type { CharacterManifest, SweepPlan, SweepSettings } from '../../core/types';
import { errorText } from '../format';
import { CompanionPicker } from '../panel/CompanionPicker';
import { AccessStep } from './AccessStep';
import { ArrivalStep } from './ArrivalStep';
import { PetStep } from './PetStep';
import { PracticeStep } from './PracticeStep';
import { StepFrame } from './StepFrame';

type StepId = 'companion' | 'pet' | 'practice' | 'arrival' | 'access' | 'when';

interface WelcomeProps {
  characters: CharacterManifest[];
  active: CharacterManifest;
  settings: SweepSettings;
  isMac: boolean;
  trashName: string;
  onChange: (patch: Partial<SweepSettings>) => Promise<void>;
  onDone: () => void;
}

/** First launch: meet a companion, watch it work on practice files, then set up your own Desktop. */
export const Welcome: React.FC<WelcomeProps> = ({
  characters,
  active,
  settings,
  isMac,
  trashName,
  onChange,
  onDone
}) => {
  // Windows needs no permission to read the Desktop
  const steps: StepId[] = isMac
    ? ['companion', 'pet', 'practice', 'arrival', 'access', 'when']
    : ['companion', 'pet', 'practice', 'arrival', 'when'];
  const [step, setStep] = useState<StepId>('companion');
  const [practicePlan, setPracticePlan] = useState<SweepPlan | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [autoSort, setAutoSort] = useState(settings.autoSortNewFiles);
  // Someone replaying the welcome may already be using their real Desktop
  const modeBefore = useRef(settings.mode);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus(), [step]);

  const position = steps.indexOf(step);
  const goBack = position > 0 ? () => setStep(steps[position - 1]) : undefined;
  const goNext = () => setStep(steps[position + 1]);

  const leave = async (patch: Partial<SweepSettings>) => {
    await onChange({ ...patch, onboardingDone: true });
    onDone();
  };
  const skip = () => void leave({ mode: modeBefore.current });

  const startPractice = async () => {
    setPreparing(true);
    setProblem(null);
    try {
      if (settings.mode !== 'sandbox') await onChange({ mode: 'sandbox' });
      await window.sweepie.resetSandbox();
      setPracticePlan(await window.sweepie.scanDesktop());
      setStep('practice');
    } catch (err) {
      setProblem(errorText(err));
    } finally {
      setPreparing(false);
    }
  };

  const frame = { heading, position: position + 1, total: steps.length, onBack: goBack, onSkip: skip };

  if (step === 'pet') {
    return (
      <PetStep
        frame={frame}
        companionName={active.name}
        preparing={preparing}
        problem={problem}
        onNext={() => void startPractice()}
      />
    );
  }

  if (step === 'practice' && practicePlan) {
    return (
      <PracticeStep
        frame={frame}
        plan={practicePlan}
        settings={settings}
        companionName={active.name}
        trashName={trashName}
        onNext={goNext}
      />
    );
  }

  if (step === 'arrival') {
    return <ArrivalStep frame={frame} companionName={active.name} onNext={goNext} />;
  }

  if (step === 'access') {
    return <AccessStep frame={frame} companionName={active.name} onNext={goNext} />;
  }

  if (step === 'when') {
    return (
      <StepFrame
        {...frame}
        title={`When should ${active.name} tidy?`}
        body="You can change this later in Settings."
        primary={{
          label: 'Done',
          onClick: () =>
            void leave({
              mode: 'real',
              autoSortNewFiles: autoSort,
              ...(autoSort && { clutterWatchdog: true })
            })
        }}
      >
        <div className="group-box choices" role="radiogroup" aria-label="When to tidy">
          <Choice
            checked={!autoSort}
            onPick={() => setAutoSort(false)}
            label="Only when I ask"
            hint="Files stay where they land until you press Sweep."
          />
          <Choice
            checked={autoSort}
            onPick={() => setAutoSort(true)}
            label="Also when new files arrive"
            hint="New downloads and screenshots on your Desktop go straight into folders. You can undo that too."
          />
        </div>
        <p className="group-note">
          Next you’ll see what’s on your Desktop. Files already there stay put until you press
          Sweep.
          Double-click {active.name} to open this window again.
        </p>
      </StepFrame>
    );
  }

  return (
    <StepFrame
      {...frame}
      title="Welcome to Sweepie"
      body="Choose a companion. It lives on your desktop and puts your files away."
      primary={{ label: 'Continue', onClick: goNext }}
    >
      <CompanionPicker
        characters={characters}
        activeId={active.id}
        onPick={(activeCharacterId) => void onChange({ activeCharacterId })}
      />
    </StepFrame>
  );
};

const Choice: React.FC<{
  checked: boolean;
  label: string;
  hint: string;
  onPick: () => void;
}> = ({ checked, label, hint, onPick }) => (
  <label className="form-row">
    <input type="radio" name="when" checked={checked} onChange={onPick} />
    <span className="form-label">
      {label}
      <small>{hint}</small>
    </span>
  </label>
);
