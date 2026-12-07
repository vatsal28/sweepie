import type { CharacterState } from '../../core/types';

export type CharacterActivity = 'normal' | 'broom' | 'cast';

export interface CharacterRigProps {
  state: CharacterState;
  facing: 'left' | 'right';
  size?: number;
  isHovered?: boolean;
  activity?: CharacterActivity;
}
