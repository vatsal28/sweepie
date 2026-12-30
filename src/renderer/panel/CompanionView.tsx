import React, { useState } from 'react';
import type { CharacterManifest, SweepSettings } from '../../core/types';
import { CharacterAvatar } from '../characters/registry';
import { Group, SelectRow, SwitchRow } from './controls';

interface CompanionViewProps {
  characters: CharacterManifest[];
  active: CharacterManifest;
  settings: SweepSettings;
  onChange: (patch: Partial<SweepSettings>) => void;
  onReloadCustom: () => void;
}

export const CompanionView: React.FC<CompanionViewProps> = ({
  characters,
  active,
  settings,
  onChange,
  onReloadCustom
}) => {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const { quietMode } = settings;
  return (
    <>
      <div className="companion-hero">
        <CharacterAvatar manifest={active} state="idle" size={96} />
        <div>
          <h2>{active.name}</h2>
          <p>{active.tagline}</p>
          <button type="button" className="btn" onClick={() => window.sweepie.summonCompanion()}>
            Call Over
          </button>
        </div>
      </div>

      <div className="companion-picker" role="radiogroup" aria-label="Companion">
        {characters.map((character) => (
          <button
            key={character.id}
            type="button"
            role="radio"
            aria-checked={character.id === active.id}
            onClick={() => onChange({ activeCharacterId: character.id })}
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

      <Group title="Behavior">
        <SwitchRow
          label="Quiet mode"
          hint="Your companion sleeps, and new files are left alone."
          checked={quietMode}
          onChange={(value) => onChange({ quietMode: value })}
        />
        <SwitchRow
          label="Wander around"
          checked={settings.idlePatrol}
          disabled={quietMode}
          onChange={(idlePatrol) => onChange({ idlePatrol })}
        />
        <SwitchRow
          label="Chase dust bunnies"
          checked={settings.dustBunnyHunt}
          disabled={quietMode}
          onChange={(dustBunnyHunt) => onChange({ dustBunnyHunt })}
        />
        <SwitchRow
          label="Look at the pointer"
          checked={settings.cursorPeek}
          disabled={quietMode}
          onChange={(cursorPeek) => onChange({ cursorPeek })}
        />
        <SwitchRow
          label="Nap when nothing’s happening"
          checked={settings.autoNap}
          disabled={quietMode}
          onChange={(autoNap) => onChange({ autoNap })}
        />
      </Group>

      <Group title="Look and sound">
        <SelectRow
          label="Size"
          value={settings.companionSize}
          options={[
            ['small', 'Small'],
            ['medium', 'Medium'],
            ['large', 'Large']
          ]}
          onChange={(companionSize) => onChange({ companionSize })}
        />
        <SelectRow
          label="Walking speed"
          value={settings.animationSpeed}
          options={[
            ['cozy', 'Slow'],
            ['normal', 'Normal'],
            ['zippy', 'Fast']
          ]}
          onChange={(animationSpeed) => onChange({ animationSpeed })}
        />
        <SwitchRow
          label="Speech bubbles"
          checked={settings.showSpeechBubbles}
          onChange={(showSpeechBubbles) => onChange({ showSpeechBubbles })}
        />
        <SwitchRow
          label="Sounds"
          checked={settings.soundEnabled}
          onChange={(soundEnabled) => onChange({ soundEnabled })}
        />
      </Group>

      <Group
        title="Your own companions"
        note="Give each one a folder with a manifest.json file and its PNG strips, then reload."
      >
        <div className="form-row">
          <button
            type="button"
            className="btn"
            onClick={() => void window.sweepie.openCharactersFolder()}
          >
            Open Folder
          </button>
          <button type="button" className="btn" onClick={onReloadCustom}>
            Reload
          </button>
        </div>
      </Group>
    </>
  );
};
