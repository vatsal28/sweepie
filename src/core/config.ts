import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { SortRule, SweepSettings } from './types';

export const DEFAULT_SORT_RULES: SortRule[] = [
  {
    category: 'Screenshots',
    extensions: ['.png', '.jpg', '.jpeg', '.webp'],
    namePrefixes: ['screenshot', 'capture', 'snip', 'screen shot', 'recording']
  },
  {
    category: 'Images',
    extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.ico', '.heic', '.avif']
  },
  {
    category: 'Documents',
    extensions: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.rtf', '.csv', '.odt']
  },
  {
    category: 'Installers',
    extensions: ['.exe', '.msi', '.msix', '.appx', '.dmg', '.pkg']
  },
  {
    category: 'Archives',
    extensions: ['.zip', '.7z', '.rar', '.tar', '.gz', '.bz2', '.xz']
  },
  {
    category: 'Media',
    extensions: ['.mp4', '.mov', '.mkv', '.avi', '.webm', '.mp3', '.wav', '.flac', '.m4a', '.ogg']
  },
  {
    category: 'Code & Data',
    extensions: ['.json', '.yaml', '.yml', '.xml', '.sql', '.js', '.ts', '.tsx', '.jsx', '.py', '.html', '.css', '.ps1', '.sh']
  }
];

export const PROTECTED_NAMES = new Set([
  'desktop.ini',
  'thumbs.db',
  '.ds_store',
  '.localized',
  'ntuser.dat'
]);

export const DEFAULT_SETTINGS: SweepSettings = {
  onboardingDone: false,
  mode: 'sandbox',
  activeCharacterId: 'mochi',
  ignoreShortcuts: true,
  ignoreExistingFolders: true,
  installerAgeDays: 14,
  screenshotAgeDays: 30,
  largeFileMb: 100,
  largeFileAgeDays: 60,
  animationSpeed: 'normal',
  companionSize: 'small',
  soundEnabled: true,
  showSpeechBubbles: true,
  startHiddenToCompanion: true,
  instantQuickSweep: false,
  quietMode: false,
  idlePatrol: true,
  autoNap: true,
  dustBunnyHunt: true,
  clutterWatchdog: true,
  // Off until someone chooses it: moving files uninvited is no way to say hello
  autoSortNewFiles: false,
  cursorPeek: true,
  moveUnsureToReview: true,
  reviewFolderName: 'For Review',
  sortUncheckedTrashSuggestions: true,
  customRules: DEFAULT_SORT_RULES,
  ignorePatterns: [],
  reminders: [
    { id: 'water', text: 'Drink some water', isOn: false, when: { kind: 'every', minutes: 60 } }
  ]
};

/** Settings saved before the welcome existed belong to people who already know their way around. */
const SAVED_BEFORE_WELCOME: Partial<SweepSettings> = {
  onboardingDone: true,
  autoSortNewFiles: true
};

export function getSweepieDataDir(): string {
  return path.join(os.homedir(), '.sweepie');
}

export function getSettingsPath(): string {
  return path.join(getSweepieDataDir(), 'settings.json');
}

export function getHistoryDir(): string {
  return path.join(getSweepieDataDir(), 'history');
}

export function getCustomCharactersDir(): string {
  return path.join(getSweepieDataDir(), 'characters');
}

export function getSandboxDir(): string {
  return path.join(getSweepieDataDir(), 'sandbox-desktop');
}

export async function loadSettings(settingsPath = getSettingsPath()): Promise<SweepSettings> {
  try {
    const raw = await fs.readFile(settingsPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SweepSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...(parsed.onboardingDone === undefined && SAVED_BEFORE_WELCOME),
      ...parsed,
      reviewFolderName:
        typeof parsed.reviewFolderName === 'string' && parsed.reviewFolderName.trim().length > 0
          ? parsed.reviewFolderName.trim()
          : DEFAULT_SETTINGS.reviewFolderName,
      customRules:
        Array.isArray(parsed.customRules) && parsed.customRules.length > 0
          ? parsed.customRules
          : DEFAULT_SORT_RULES,
      ignorePatterns: Array.isArray(parsed.ignorePatterns) ? parsed.ignorePatterns : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : DEFAULT_SETTINGS.reminders
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(
  settings: SweepSettings,
  settingsPath = getSettingsPath()
): Promise<SweepSettings> {
  await fs.mkdir(path.dirname(settingsPath), { recursive: true });
  await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
  return settings;
}
