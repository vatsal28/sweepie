import React, { useState } from 'react';
import type { CharacterManifest } from '../../core/types';
import { CharacterAvatar } from '../characters/registry';

interface CompanionPickerProps {
  characters: CharacterManifest[];
  activeId: string;
  onPick: (id: string) => void;
}

export const CompanionPicker: React.FC<CompanionPickerProps> = ({
  characters,
  activeId,
  onPick
}) => {
  const [previewId, setPreviewId] = useState<string | null>(null);
  return (
    <div className="companion-picker" role="radiogroup" aria-label="Companion">
      {characters.map((character) => (
        <button
          key={character.id}
          type="button"
          role="radio"
          aria-checked={character.id === activeId}
          onClick={() => onPick(character.id)}
          onMouseEnter={() => setPreviewId(character.id)}
          onMouseLeave={() => setPreviewId(null)}
        >
          <span className="companion-thumb">
            <CharacterAvatar
              manifest={character}
              state={previewId === character.id ? 'sweep' : 'idle'}
              playing={previewId === character.id}
              size={72}
            />
          </span>
          {character.name}
        </button>
      ))}
    </div>
  );
};
