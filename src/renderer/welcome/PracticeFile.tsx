import React from 'react';
import { FileIcon } from '../fileIcons';

interface PracticeFileProps {
  icon: string | undefined;
  name: string;
  note: string;
  isAway: boolean;
}

export const PracticeFile: React.FC<PracticeFileProps> = ({ icon, name, note, isAway }) => (
  <li className={isAway ? 'is-away' : undefined}>
    <FileIcon src={icon} />
    <span>
      <span className="action-filename">{name}</span>
      <small>{note}</small>
    </span>
  </li>
);
