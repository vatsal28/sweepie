import { contextBridge, ipcRenderer } from 'electron';
import type { AccessKind } from '../main/access';
import { LOCALE_ARGUMENT } from '../core/regionalLocale';
import type { ReminderAnswer } from '../core/reminders';
import type {
  ArrangeIconsResult,
  CharacterManifest,
  DesktopChangeEvent,
  DesktopIconPoint,
  OverlayCommand,
  SweepAction,
  SweepPlan,
  SweepProgressEvent,
  SweepSettings,
  UndoResult,
  UndoSession
} from '../core/types';

export interface SweepieBridge {
  platform: NodeJS.Platform;
  /** For writing dates and times. Undefined means the browser's own. */
  locale?: string;
  getSettings: () => Promise<SweepSettings>;
  saveSettings: (settings: SweepSettings) => Promise<SweepSettings>;
  scanDesktop: () => Promise<SweepPlan>;
  executeSweep: (actions: SweepAction[]) => Promise<UndoSession>;
  cancelSweep: () => Promise<void>;
  notifyArrivedAtIcon: (actionId: string) => void;
  arrangeDesktopIcons: () => Promise<ArrangeIconsResult>;
  dismissArrangePrompt: () => void;
  listHistory: () => Promise<UndoSession[]>;
  undoSession: (sessionId: string) => Promise<UndoResult>;
  undoLastSweep: () => Promise<UndoResult | null>;
  resetSandbox: () => Promise<DesktopIconPoint[]>;
  getSandboxIcons: () => Promise<DesktopIconPoint[]>;
  listCustomCharacters: () => Promise<CharacterManifest[]>;
  openRootFolder: () => Promise<void>;
  openCharactersFolder: () => Promise<void>;
  openRecycleBin: () => Promise<void>;
  setOverlayIgnoreMouse: (ignore: boolean) => void;
  openPanel: () => void;
  showCompanionMenu: () => void;
  getFileIcons: (paths: string[], size: 'list' | 'desktop') => Promise<Record<string, string>>;
  getAccentColor: () => Promise<string | null>;
  requestAccess: (kind: AccessKind) => Promise<boolean>;
  openPrivacySettings: (kind: AccessKind) => Promise<void>;
  openPanelIfHidden: () => void;
  summonCompanion: () => void;
  notifyPetted: (tickled: boolean) => void;
  demonstrateNewFile: () => Promise<string | null>;
  answerReminder: (id: string, answer: ReminderAnswer) => void;
  onOverlayCommand: (listener: (cmd: OverlayCommand) => void) => () => void;
  onSweepProgress: (listener: (event: SweepProgressEvent) => void) => () => void;
  onDesktopChanged: (listener: (event: DesktopChangeEvent) => void) => () => void;
  onSettingsChanged: (listener: (settings: SweepSettings) => void) => () => void;
  onAccentColorChanged: (listener: (color: string | null) => void) => () => void;
  onShowView: (listener: (view: string) => void) => () => void;
  onCompanionPetted: (listener: (tickled: boolean) => void) => () => void;
}

function subscribe<T>(channel: string, listener: (value: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, value: T) => listener(value);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

const api: SweepieBridge = {
  platform: process.platform,
  locale: process.argv
    .find((arg) => arg.startsWith(LOCALE_ARGUMENT))
    ?.slice(LOCALE_ARGUMENT.length),
  getSettings: () => ipcRenderer.invoke('sweepie:get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('sweepie:save-settings', settings),
  scanDesktop: () => ipcRenderer.invoke('sweepie:scan-desktop'),
  executeSweep: (actions) => ipcRenderer.invoke('sweepie:execute-sweep', actions),
  cancelSweep: () => ipcRenderer.invoke('sweepie:cancel-sweep'),
  notifyArrivedAtIcon: (actionId) =>
    ipcRenderer.send('sweepie:arrived-at-icon', actionId),
  arrangeDesktopIcons: () => ipcRenderer.invoke('sweepie:arrange-desktop-icons'),
  dismissArrangePrompt: () => ipcRenderer.send('sweepie:dismiss-arrange-prompt'),
  listHistory: () => ipcRenderer.invoke('sweepie:list-history'),
  undoSession: (sessionId) => ipcRenderer.invoke('sweepie:undo-session', sessionId),
  undoLastSweep: () => ipcRenderer.invoke('sweepie:undo-last-sweep'),
  resetSandbox: () => ipcRenderer.invoke('sweepie:reset-sandbox'),
  getSandboxIcons: () => ipcRenderer.invoke('sweepie:get-sandbox-icons'),
  listCustomCharacters: () => ipcRenderer.invoke('sweepie:list-custom-characters'),
  openRootFolder: () => ipcRenderer.invoke('sweepie:open-root-folder'),
  openCharactersFolder: () => ipcRenderer.invoke('sweepie:open-characters-folder'),
  openRecycleBin: () => ipcRenderer.invoke('sweepie:open-recycle-bin'),
  setOverlayIgnoreMouse: (ignore) =>
    ipcRenderer.send('sweepie:overlay-ignore-mouse', ignore),
  openPanel: () => ipcRenderer.send('sweepie:open-panel'),
  showCompanionMenu: () => ipcRenderer.send('sweepie:show-companion-menu'),
  getFileIcons: (paths, size) => ipcRenderer.invoke('sweepie:get-file-icons', paths, size),
  getAccentColor: () => ipcRenderer.invoke('sweepie:get-accent-color'),
  requestAccess: (kind) => ipcRenderer.invoke('sweepie:request-access', kind),
  openPrivacySettings: (kind) => ipcRenderer.invoke('sweepie:open-privacy-settings', kind),
  openPanelIfHidden: () => ipcRenderer.send('sweepie:open-panel-if-hidden'),
  summonCompanion: () => ipcRenderer.send('sweepie:summon-companion'),
  notifyPetted: (tickled) => ipcRenderer.send('sweepie:companion-petted', tickled),
  demonstrateNewFile: () => ipcRenderer.invoke('sweepie:demonstrate-new-file'),
  answerReminder: (id, answer) => ipcRenderer.send('sweepie:answer-reminder', id, answer),
  onOverlayCommand: (listener) => subscribe('sweepie:overlay-command', listener),
  onSweepProgress: (listener) => subscribe('sweepie:sweep-progress', listener),
  onDesktopChanged: (listener) => subscribe('sweepie:desktop-changed', listener),
  onSettingsChanged: (listener) => subscribe('sweepie:settings-changed', listener),
  onAccentColorChanged: (listener) => subscribe('sweepie:accent-color', listener),
  onShowView: (listener) => subscribe('sweepie:show-view', listener),
  onCompanionPetted: (listener) => subscribe('sweepie:companion-petted', listener)
};

contextBridge.exposeInMainWorld('sweepie', api);
