import React from 'react';
import type { SweepSettings } from '../../core/types';
import { Group, NumberField, SwitchRow, TextField } from './controls';
import { DEFAULT_RULES, FolderRules } from './FolderRules';

interface SettingsViewProps {
  settings: SweepSettings;
  isMac: boolean;
  trashName: string;
  onChange: (patch: Partial<SweepSettings>) => void;
  onShowWelcome: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  isMac,
  trashName,
  onChange,
  onShowWelcome
}) => (
  <>
    <Group title="New files" note={settings.quietMode && 'Paused while quiet mode is on.'}>
      <SwitchRow
        label="Notice new files on the Desktop"
        checked={settings.clutterWatchdog}
        disabled={settings.quietMode}
        onChange={(clutterWatchdog) => onChange({ clutterWatchdog })}
      />
      <SwitchRow
        label="Put them in folders automatically"
        checked={settings.autoSortNewFiles}
        disabled={settings.quietMode || !settings.clutterWatchdog}
        onChange={(autoSortNewFiles) => onChange({ autoSortNewFiles })}
      />
    </Group>

    <Group title="Folders">
      <FolderRules
        rules={settings.customRules}
        onChange={(customRules) => onChange({ customRules })}
        onRestoreDefaults={() =>
          onChange({
            customRules: DEFAULT_RULES,
            moveUnsureToReview: true,
            reviewFolderName: 'For Review'
          })
        }
      />
    </Group>

    <Group>
      <SwitchRow
        label="Collect everything else in one folder"
        checked={settings.moveUnsureToReview}
        onChange={(moveUnsureToReview) => onChange({ moveUnsureToReview })}
      />
      {settings.moveUnsureToReview && (
        <TextField
          label="Folder name"
          value={settings.reviewFolderName}
          onCommit={(reviewFolderName) => onChange({ reviewFolderName })}
        />
      )}
      <SwitchRow
        label={isMac ? 'Leave apps, aliases and web links alone' : 'Leave shortcuts alone'}
        checked={settings.ignoreShortcuts}
        onChange={(ignoreShortcuts) => onChange({ ignoreShortcuts })}
      />
      <SwitchRow
        label="Leave existing folders alone"
        checked={settings.ignoreExistingFolders}
        onChange={(ignoreExistingFolders) => onChange({ ignoreExistingFolders })}
      />
    </Group>

    <Group title={`Suggest for the ${trashName}`}>
      <NumberField
        label="Installers older than"
        unit="days"
        min={1}
        max={365}
        value={settings.installerAgeDays}
        onCommit={(installerAgeDays) => onChange({ installerAgeDays })}
      />
      <NumberField
        label="Screenshots older than"
        unit="days"
        min={1}
        max={365}
        value={settings.screenshotAgeDays}
        onCommit={(screenshotAgeDays) => onChange({ screenshotAgeDays })}
      />
      <NumberField
        label={`Files unchanged for ${settings.largeFileAgeDays} days and larger than`}
        unit="MB"
        min={10}
        max={10000}
        value={settings.largeFileMb}
        onCommit={(largeFileMb) => onChange({ largeFileMb })}
      />
      <SwitchRow
        label="Put the ones I leave unchecked into folders"
        checked={settings.sortUncheckedTrashSuggestions}
        onChange={(sortUncheckedTrashSuggestions) => onChange({ sortUncheckedTrashSuggestions })}
      />
    </Group>

    <Group title="Opening and sweeping">
      <SwitchRow
        label="Show this window when Sweepie opens"
        checked={!settings.startHiddenToCompanion}
        onChange={(shown) => onChange({ startHiddenToCompanion: !shown })}
      />
      <SwitchRow
        label="Ask before a sweep started from the companion"
        checked={!settings.instantQuickSweep}
        onChange={(ask) => onChange({ instantQuickSweep: !ask })}
      />
      <div className="form-row">
        <span className="form-label">See the welcome again</span>
        <button type="button" className="btn" onClick={onShowWelcome}>
          Show
        </button>
      </div>
    </Group>
  </>
);
