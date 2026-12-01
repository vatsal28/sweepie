import type { CharacterState } from '../../core/types';

export interface CharacterRigProps {
  state: CharacterState;
  facing: 'left' | 'right';
  size?: number;
  isHovered?: boolean;
}
