// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  DesktopChangeEvent,
  SweepAction,
  SweepPlan,
  SweepProgressEvent,
  SweepSettings,
  UndoSession
} from '../src/core/types';
import { DEFAULT_SETTINGS } from '../src/core/config';
import { PanelApp } from '../src/renderer/panel/PanelApp';

const FILE: SweepAction = {
  id: 'a',
  kind: 'sort',
  fileName: 'Notes.md',
  sourcePath: '/practice/Notes.md',
  targetPath: '/practice/Documents/Notes.md',
  category: 'Documents',
  isDirectory: false,
  reason: '',
  sizeBytes: 10,
  selected: true
};
const PLAN: SweepPlan = {
  scanId: 'scan',
  rootDir: '/practice',
  isSandbox: true,
  scannedAt: '',
  totalEntries: 1,
  skippedCount: 0,
  usedRealIconCoords: true,
  reclaimableBytes: 0,
  actions: [FILE]
};
const SESSION: UndoSession = {
  sessionId: 's',
  rootDir: '/practice',
  isSandbox: true,
  executedAt: '2026-12-30T10:00:00Z',
  createdDirs: [],
  records: [{ actionId: 'a', kind: 'sort', sourcePath: FILE.sourcePath, status: 'moved' }]
};

let root: Root;
let host: HTMLElement;
let settings: SweepSettings;
let desktopAllowed: boolean;
let undone: string[];
const progressListeners = new Set<(event: SweepProgressEvent) => void>();
const desktopListeners = new Set<(event: DesktopChangeEvent) => void>();
const petListeners = new Set<(tickled: boolean) => void>();
let showView: (view: string) => void;
let summoned: number;
let demonstrate: () => Promise<string | null>;

const listen =
  <T>(listeners: Set<T>) =>
  (listener: T) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
const emitProgress = (event: SweepProgressEvent) => progressListeners.forEach((l) => l(event));

async function open(platform: string, saved: Partial<SweepSettings> = {}): Promise<void> {
  settings = { ...DEFAULT_SETTINGS, ...saved };
  window.sweepie = {
    platform,
    getSettings: async () => settings,
    saveSettings: async (next: SweepSettings) => (settings = next),
    scanDesktop: async () => PLAN,
    resetSandbox: async () => [],
    listHistory: async () => [],
    listCustomCharacters: async () => [],
    getFileIcons: async () => ({}),
    dismissArrangePrompt: () => undefined,
    summonCompanion: () => summoned++,
    onCompanionPetted: listen(petListeners),
    demonstrateNewFile: () => demonstrate(),
    cancelSweep: async () => undefined,
    requestAccess: async (kind: string) => kind !== 'desktop' || desktopAllowed,
    executeSweep: async () => {
      emitProgress({ phase: 'starting', currentIndex: 0, total: 1 });
      emitProgress({ phase: 'completed', currentIndex: 1, total: 1, action: FILE });
      emitProgress({ phase: 'finished', currentIndex: 1, total: 1, session: SESSION });
      return SESSION;
    },
    undoSession: async (sessionId: string) => {
      undone.push(sessionId);
      return { sessionId, restoredCount: 1, restoredTrashCount: 0, restoredIconPosCount: 0, trashedNoteCount: 0, errors: [] };
    },
    onSweepProgress: listen(progressListeners),
    onDesktopChanged: listen(desktopListeners),
    onSettingsChanged: () => () => undefined,
    onShowView: (listener: typeof showView) => {
      showView = listener;
      return () => undefined;
    }
  } as unknown as typeof window.sweepie;
  await act(async () => root.render(createElement(PanelApp)));
}

const title = () => host.querySelector('h1')!.textContent;
const button = (label: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent === label);
const press = (label: string) => act(async () => button(label)!.click());
const pet = (tickled: boolean) => act(async () => petListeners.forEach((l) => l(tickled)));

/** Presses Continue on the companion and petting steps. */
async function goToPractice(): Promise<void> {
  await press('Continue');
  await press('Continue');
  expect(title()).toBe('Try it on some made-up files');
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  desktopAllowed = true;
  undone = [];
  summoned = 0;
  demonstrate = async () => {
    const filePath = '/practice/Vacation Plans.pdf';
    desktopListeners.forEach((l) =>
      l({ reason: 'new-file', fileName: 'Vacation Plans.pdf', filePath })
    );
    return 'Documents';
  };
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('the welcome', () => {
  it('goes from a practice sweep and undo to the real Desktop, with nothing automatic', async () => {
    await open('darwin');
    expect(title()).toBe('Welcome to Sweepie');
    await goToPractice();
    await press('Sweep');
    expect(title()).toBe('1 file put away');
    expect(host.querySelector('.practice-files')!.textContent).toContain('Moved to Documents');
    await press('Undo');
    expect(undone).toEqual(['s']);
    expect(title()).toBe('Back where it was');
    await press('Continue');
    await press('Save a File');
    expect(host.querySelector('.practice-files')!.textContent).toContain('Moved to Documents');
    expect(settings).toMatchObject({ mode: 'sandbox', autoSortNewFiles: false });
    await press('Continue');
    await press('Allow…');
    await press('Continue');
    await press('Done');
    expect(settings).toMatchObject({ onboardingDone: true, mode: 'real', autoSortNewFiles: false });
    expect(title()).toBe('Desktop');
  });

  it('turns on automatic sorting only for someone who picks it', async () => {
    await open('win32');
    await goToPractice();
    await press('Sweep');
    await press('Continue');
    await press('Continue');
    expect(title()).toMatch(/^When should/); // Windows has no access step
    await act(async () => host.querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click());
    await press('Done');
    expect(settings).toMatchObject({ mode: 'real', autoSortNewFiles: true, clutterWatchdog: true });
  });

  it('words its buttons the way each system does', async () => {
    await open('win32');
    expect(button('Skip setup')).toBeDefined();
    await act(async () => root.render(null));
    await open('darwin');
    expect(button('Skip Setup')).toBeDefined();
  });

  it('leaves someone who skips with the practice files', async () => {
    await open('darwin');
    await press('Skip Setup');
    expect(settings).toMatchObject({ onboardingDone: true, mode: 'sandbox', autoSortNewFiles: false });
    expect(title()).toBe('Desktop');
  });

  it('does not go near the real Desktop when macOS access is refused', async () => {
    desktopAllowed = false;
    await open('darwin');
    await goToPractice();
    await press('Sweep');
    await press('Continue');
    await press('Continue');
    await press('Allow…');
    expect(host.textContent).toContain('Not allowed yet');
    expect(button('Continue')!.disabled).toBe(true);
    await press('Not Now');
    expect(settings).toMatchObject({ onboardingDone: true, mode: 'sandbox' });
  });

  it('calls the companion over and notices when it is petted', async () => {
    await open('darwin');
    expect(summoned).toBe(0);
    await press('Continue');
    expect(summoned).toBe(1);
    expect(title()).toBe('Say hello to Mochi');
    await pet(false);
    expect(title()).toBe('Mochi likes that');
    await pet(true);
    expect(title()).toBe('Mochi is ticklish');
  });

  it('lets you try the new file again if it was stopped', async () => {
    demonstrate = async () => null;
    await open('darwin');
    await goToPractice();
    await press('Sweep');
    await press('Continue');
    await press('Save a File');
    expect(host.querySelector('.practice-files')).toBeNull();
    expect(button('Save a File')!.disabled).toBe(false);
  });

  it('keeps up when Undo is pressed on the companion instead', async () => {
    await open('darwin');
    await goToPractice();
    await press('Sweep');
    await act(async () => desktopListeners.forEach((l) => l({ reason: 'undo' })));
    expect(title()).toBe('Back where it was');
  });

  it('can be replayed, and puts you back on your own Desktop if you skip', async () => {
    await open('darwin', { onboardingDone: true, mode: 'real', autoSortNewFiles: true });
    expect(title()).toBe('Desktop');
    await act(async () => showView('welcome'));
    await goToPractice();
    expect(settings.mode).toBe('sandbox');
    await press('Skip Setup');
    expect(settings).toMatchObject({ mode: 'real', autoSortNewFiles: true });
  });
});
