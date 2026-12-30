import React from 'react';
import { buttonLabel } from '../platform';

interface StepButton {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

/** What every step gets from the welcome itself. */
export interface FrameProps {
  heading: React.RefObject<HTMLHeadingElement>;
  position: number;
  total: number;
  onBack?: () => void;
  onSkip: () => void;
}

interface StepFrameProps extends FrameProps {
  title: string;
  body: React.ReactNode;
  problem?: string | null;
  primary: StepButton;
  secondary?: StepButton;
  children: React.ReactNode;
}

export const StepFrame: React.FC<StepFrameProps> = ({
  heading,
  position,
  total,
  onBack,
  onSkip,
  title,
  body,
  problem,
  primary,
  secondary,
  children
}) => (
  <div className="welcome">
    <header className="welcome-top">
      Step {position} of {total}
    </header>
    <main>
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      <p className="welcome-body" role="status">
        {body}
      </p>
      {problem && (
        <div className="notice notice-problem" role="alert">
          <p>{problem}</p>
        </div>
      )}
      {children}
    </main>
    <footer className="sweep-bar">
      <button type="button" className="btn" onClick={onSkip}>
        {buttonLabel('Skip Setup')}
      </button>
      <div className="welcome-buttons">
        {onBack && (
          <button type="button" className="btn" onClick={onBack}>
            Back
          </button>
        )}
        {secondary && (
          <button
            type="button"
            className="btn"
            disabled={secondary.disabled}
            onClick={secondary.onClick}
          >
            {buttonLabel(secondary.label)}
          </button>
        )}
        <button
          type="button"
          className="btn btn-default"
          disabled={primary.disabled}
          onClick={primary.onClick}
        >
          {buttonLabel(primary.label)}
        </button>
      </div>
    </footer>
  </div>
);
