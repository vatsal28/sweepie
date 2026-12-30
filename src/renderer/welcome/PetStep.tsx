import React, { useEffect, useState } from 'react';
import { StepFrame, type FrameProps } from './StepFrame';

interface PetStepProps {
  frame: FrameProps;
  companionName: string;
  /** Set while the practice files are being laid out for the next step. */
  preparing: boolean;
  problem: string | null;
  onNext: () => void;
}

/** Calls the companion over to be petted, which also shows that it is there to be clicked. */
export const PetStep: React.FC<PetStepProps> = ({
  frame,
  companionName,
  preparing,
  problem,
  onNext
}) => {
  const [petted, setPetted] = useState(false);
  const [tickled, setTickled] = useState(false);

  useEffect(() => {
    window.sweepie.summonCompanion();
    return window.sweepie.onCompanionPetted((wasTickled) => {
      setPetted(true);
      if (wasTickled) setTickled(true);
    });
  }, []);

  let title = `Say hello to ${companionName}`;
  if (petted) title = `${companionName} likes that`;
  if (tickled) title = `${companionName} is ticklish`;

  return (
    <StepFrame
      {...frame}
      title={title}
      body={
        petted
          ? `${companionName} stays on your desktop while Sweepie is open.`
          : `${companionName} is on your desktop, not in this window. Go and give it a pet.`
      }
      problem={problem}
      primary={{ label: 'Continue', disabled: preparing, onClick: onNext }}
    >
      <div className="group-box">
        <PetRow label="Pet" hint={`Click ${companionName} once.`} done={petted} />
        <PetRow label="Tickle" hint="Click three times, quickly." done={tickled} />
      </div>
      <p className="group-note">
        You can also drag {companionName} somewhere else, or right-click for a menu.
      </p>
    </StepFrame>
  );
};

const PetRow: React.FC<{ label: string; hint: string; done: boolean }> = ({
  label,
  hint,
  done
}) => (
  <div className="form-row">
    <span className="form-label">
      {label}
      <small>{hint}</small>
    </span>
    {done && <span className="form-unit">Done</span>}
  </div>
);
