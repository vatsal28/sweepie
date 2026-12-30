import React, { useEffect, useState } from 'react';
import { useFileIcons } from '../fileIcons';
import { errorText } from '../format';
import { PracticeFile } from './PracticeFile';
import { StepFrame, type FrameProps } from './StepFrame';

interface ArrivalStepProps {
  frame: FrameProps;
  companionName: string;
  onNext: () => void;
}

/** Shows a new file being put away by itself, before anyone is asked whether they want that. */
export const ArrivalStep: React.FC<ArrivalStepProps> = ({ frame, companionName, onNext }) => {
  const [running, setRunning] = useState(false);
  const [file, setFile] = useState<{ name: string; path: string } | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const iconFor = useFileIcons(file ? [file.path] : [], 'list');

  useEffect(
    () =>
      window.sweepie.onDesktopChanged((event) => {
        if (event.reason === 'new-file') setFile({ name: event.fileName, path: event.filePath });
      }),
    []
  );

  const demonstrate = async () => {
    setRunning(true);
    setProblem(null);
    try {
      const movedTo = await window.sweepie.demonstrateNewFile();
      setFolder(movedTo);
      if (!movedTo) setFile(null);
    } catch (err) {
      setProblem(errorText(err));
      setFile(null);
    } finally {
      setRunning(false);
    }
  };

  let title = `${companionName} can keep watch too`;
  let body =
    'Sweepie can put new files away as they arrive. Save a made-up file to see what that’s like.';
  if (folder) {
    title = 'Put away without a click';
    body = `In a moment you’ll choose whether ${companionName} does this on your own Desktop.`;
  } else if (file) {
    title = 'A new file just arrived';
    body = 'You don’t need to press anything.';
  }

  const continueButton = { label: 'Continue', onClick: onNext };
  return (
    <StepFrame
      {...frame}
      title={title}
      body={body}
      problem={problem}
      primary={
        folder
          ? continueButton
          : { label: 'Save a File', disabled: running, onClick: () => void demonstrate() }
      }
      secondary={folder || running ? undefined : continueButton}
      onBack={running ? undefined : frame.onBack}
      onSkip={() => {
        if (running) void window.sweepie.cancelSweep();
        frame.onSkip();
      }}
    >
      {file && (
        <ul className="practice-files practice-files-single">
          <PracticeFile
            icon={iconFor(file.path)}
            name={file.name}
            note={folder ? `Moved to ${folder}` : 'On the desktop'}
            isAway={folder !== null}
          />
        </ul>
      )}
    </StepFrame>
  );
};
