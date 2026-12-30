import React from 'react';
import type { CharacterManifest, SweepSettings } from '../../core/types';
import { CharacterAvatar } from '../characters/registry';
import { CompanionPicker } from './CompanionPicker';
import { buttonLabel } from '../platform';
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
  const { quietMode } = settings;
  return (
    <>
      <div className="companion-hero">
        <CharacterAvatar manifest={active} state="idle" size={96} />
        <div>
          <h2>{active.name}</h2>
          <p>{active.tagline}</p>
          <button type="button" className="btn" onClick={() => window.sweepie.summonCompanion()}>
            {buttonLabel('Call Over')}
          </button>
        </div>
      </div>

      <CompanionPicker
        characters={characters}
        activeId={active.id}
        onPick={(activeCharacterId) => onChange({ activeCharacterId })}
      />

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
            {buttonLabel('Open Folder')}
          </button>
          <button type="button" className="btn" onClick={onReloadCustom}>
            Reload
          </button>
        </div>
      </Group>
    </>
  );
};
