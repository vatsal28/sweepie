import { contextBridge, ipcRenderer } from 'electron';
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
  cycleCharacter: () => Promise<string>;
  resetSandbox: () => Promise<DesktopIconPoint[]>;
  getSandboxIcons: () => Promise<DesktopIconPoint[]>;
  listCustomCharacters: () => Promise<CharacterManifest[]>;
  openRootFolder: () => Promise<void>;
  openCharactersFolder: () => Promise<void>;
  openRecycleBin: () => Promise<void>;
  setOverlayIgnoreMouse: (ignore: boolean) => void;
  openPanel: () => void;
  openPanelIfHidden: () => void;
  summonCompanion: () => void;
  spawnDustBunny: () => void;
  onOverlayCommand: (listener: (cmd: OverlayCommand) => void) => () => void;
  onSweepProgress: (listener: (event: SweepProgressEvent) => void) => () => void;
  onDesktopChanged: (listener: (event: DesktopChangeEvent) => void) => () => void;
  onSettingsChanged: (listener: (settings: SweepSettings) => void) => () => void;
}

const api: SweepieBridge = {
  platform: process.platform,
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
  cycleCharacter: () => ipcRenderer.invoke('sweepie:cycle-character'),
  resetSandbox: () => ipcRenderer.invoke('sweepie:reset-sandbox'),
  getSandboxIcons: () => ipcRenderer.invoke('sweepie:get-sandbox-icons'),
  listCustomCharacters: () => ipcRenderer.invoke('sweepie:list-custom-characters'),
  openRootFolder: () => ipcRenderer.invoke('sweepie:open-root-folder'),
  openCharactersFolder: () => ipcRenderer.invoke('sweepie:open-characters-folder'),
  openRecycleBin: () => ipcRenderer.invoke('sweepie:open-recycle-bin'),
  setOverlayIgnoreMouse: (ignore) =>
    ipcRenderer.send('sweepie:overlay-ignore-mouse', ignore),
  openPanel: () => ipcRenderer.send('sweepie:open-panel'),
  openPanelIfHidden: () => ipcRenderer.send('sweepie:open-panel-if-hidden'),
  summonCompanion: () => ipcRenderer.send('sweepie:summon-companion'),
  spawnDustBunny: () => ipcRenderer.send('sweepie:spawn-dust-bunny'),
  onOverlayCommand: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, cmd: OverlayCommand) =>
      listener(cmd);
    ipcRenderer.on('sweepie:overlay-command', handler);
    return () => ipcRenderer.removeListener('sweepie:overlay-command', handler);
  },
  onSweepProgress: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, ev: SweepProgressEvent) =>
      listener(ev);
    ipcRenderer.on('sweepie:sweep-progress', handler);
    return () => ipcRenderer.removeListener('sweepie:sweep-progress', handler);
  },
  onDesktopChanged: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, ev: DesktopChangeEvent) =>
      listener(ev);
    ipcRenderer.on('sweepie:desktop-changed', handler);
    return () => ipcRenderer.removeListener('sweepie:desktop-changed', handler);
  },
  onSettingsChanged: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, settings: SweepSettings) =>
      listener(settings);
    ipcRenderer.on('sweepie:settings-changed', handler);
    return () => ipcRenderer.removeListener('sweepie:settings-changed', handler);
  }
};

contextBridge.exposeInMainWorld('sweepie', api);
