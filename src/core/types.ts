export type ActionKind = 'duplicate' | 'sort' | 'trash-suggestion';

export type CharacterState =
  | 'idle'
  | 'walk'
  | 'inspect'
  | 'sweep'
  | 'celebrate'
  | 'sleep';

export interface DesktopIconPoint {
  filePath: string;
  fileName: string;
  /** Screen coordinates in Electron DIPs (device-independent pixels). */
  x: number;
  y: number;
  /** Raw Windows IFolderView client coordinates for exact icon position restore. */
  rawX?: number;
  rawY?: number;
  /** Native OS desktop grid spacing in raw client pixels (when available). */
  spacingX?: number;
  spacingY?: number;
  width?: number;
  height?: number;
}

export interface ArrangeIconsResult {
  arrangedCount: number;
  autoArrange: boolean;
}

export interface SavedIconPosition {
  filePath: string;
  rawX: number;
  rawY: number;
}

export interface SweepAction {
  id: string;
  kind: ActionKind;
  sourcePath: string;
  fileName: string;
  isDirectory: boolean;
  targetPath?: string;
  category?: string;
  reason: string;
  sizeBytes: number;
  selected: boolean;
  duplicateGroupId?: string;
  keptOriginalPath?: string;
  iconPos?: { x: number; y: number };
}

export interface SweepPlan {
  scanId: string;
  rootDir: string;
  isSandbox: boolean;
  scannedAt: string;
  totalEntries: number;
  skippedCount: number;
  actions: SweepAction[];
  reclaimableBytes: number;
  usedRealIconCoords: boolean;
}

export interface SortRule {
  category: string;
  extensions: string[];
  namePrefixes?: string[];
}

export interface Reminder {
  id: string;
  text: string;
  isOn: boolean;
  /** `time` is "HH:MM" on a 24-hour clock. */
  when: { kind: 'every'; minutes: number } | { kind: 'daily'; time: string };
}

export interface SweepSettings {
  /** False until someone finishes or skips the welcome. */
  onboardingDone: boolean;
  mode: 'sandbox' | 'real';
  activeCharacterId: string;
  ignoreShortcuts: boolean;
  ignoreExistingFolders: boolean;
  installerAgeDays: number;
  screenshotAgeDays: number;
  largeFileMb: number;
  largeFileAgeDays: number;
  animationSpeed: 'cozy' | 'normal' | 'zippy';
  companionSize: 'small' | 'medium' | 'large';
  soundEnabled: boolean;
  showSpeechBubbles: boolean;
  startHiddenToCompanion: boolean;
  instantQuickSweep: boolean;
  quietMode: boolean;
  idlePatrol: boolean;
  autoNap: boolean;
  dustBunnyHunt: boolean;
  clutterWatchdog: boolean;
  autoSortNewFiles: boolean;
  cursorPeek: boolean;
  moveUnsureToReview: boolean;
  reviewFolderName: string;
  sortUncheckedTrashSuggestions: boolean;
  customRules: SortRule[];
  ignorePatterns: string[];
  reminders: Reminder[];
}

export interface TrashedLocation {
  trashedPath: string;
  trashedFileId?: string;
}

export interface UndoRecord {
  actionId: string;
  kind: ActionKind;
  sourcePath: string;
  targetPath?: string;
  /** Recorded path inside OS Trash (e.g. ~/.Trash on macOS) for exact Full Undo restore. */
  trashedPath?: string;
  /** Identity of the trashed item, so Undo never restores a different file from the same path. */
  trashedFileId?: string;
  status: 'moved' | 'trashed' | 'failed';
  error?: string;
}

export interface UndoSession {
  sessionId: string;
  rootDir: string;
  isSandbox: boolean;
  executedAt: string;
  undoneAt?: string;
  createdDirs: string[];
  savedIconPositions?: SavedIconPosition[];
  records: UndoRecord[];
}

export interface UndoResult {
  sessionId: string;
  restoredCount: number;
  restoredTrashCount: number;
  restoredIconPosCount: number;
  trashedNoteCount: number;
  errors: string[];
}

export interface SpriteSheetDef {
  file: string;
  frames: number;
  fps: number;
}

export interface CharacterManifest {
  id: string;
  name: string;
  tagline: string;
  author: string;
  kind: 'svg-rig' | 'spritesheet';
  pixelated?: boolean;
  width: number;
  height: number;
  accentColor: string;
  speechLines: Record<CharacterState, string[]>;
  /** Resolved file:// or data URLs for spritesheet packs */
  sheets?: Partial<Record<CharacterState, SpriteSheetDef & { url?: string }>>;
  /** Optional specialized activity animation strips (e.g. Nimbus broom flight & wand spell-casting) */
  extraSheets?: Partial<Record<'broom' | 'cast', SpriteSheetDef & { url?: string }>>;
}

export interface ArrangeStepPayload {
  stepId: string;
  fileName: string;
  filePath: string;
  fromPos: { x: number; y: number };
  toPos: { x: number; y: number };
}

export interface OverlayCommand {
  type:
    | 'set-character'
    | 'set-settings'
    | 'set-sandbox-icons'
    | 'start-sweep-step'
    | 'action-completed'
    | 'sweep-finished'
    | 'arrange-step'
    | 'arrange-completed'
    | 'dismiss-arrange-prompt'
    | 'trigger-quick-sweep'
    | 'undo-completed'
    | 'reset-idle'
    | 'summon'
    | 'spawn-dust-bunny'
    | 'clutter-spotted'
    | 'set-reminder';
  characterId?: string;
  settings?: SweepSettings;
  sandboxIcons?: DesktopIconPoint[];
  action?: SweepAction;
  arrangeStep?: ArrangeStepPayload;
  stepIndex?: number;
  totalSteps?: number;
  success?: boolean;
  /** Missing when there is nothing to say any more. */
  reminder?: Reminder;
  /** Where to come when called. */
  summonPos?: { x: number; y: number };
  summaryText?: string;
  promptArrange?: boolean;
  spottedFile?: {
    fileName: string;
    filePath: string;
    iconPos?: { x: number; y: number };
  };
}

export type DesktopChangeEvent =
  | { reason: 'new-file'; fileName: string; filePath: string }
  | { reason: 'auto-sort'; movedCount: number }
  | { reason: 'undo' };

export interface SweepProgressEvent {
  phase: 'starting' | 'walking' | 'sweeping' | 'completed' | 'finished' | 'cancelled';
  currentIndex: number;
  total: number;
  action?: SweepAction;
  session?: UndoSession;
}
