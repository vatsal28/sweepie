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
let showView: (view: string) => void;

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

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  desktopAllowed = true;
  undone = [];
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
    await press('Continue');
    expect(title()).toBe('Try it on some made-up files');
    await press('Sweep');
    expect(title()).toBe('1 file put away');
    expect(host.querySelector('.practice-files')!.textContent).toContain('Moved to Documents');
    await press('Undo');
    expect(undone).toEqual(['s']);
    expect(title()).toBe('Back where it was');
    await press('Continue');
    expect(settings.mode).toBe('sandbox');
    await press('Allow…');
    await press('Continue');
    await press('Done');
    expect(settings).toMatchObject({ onboardingDone: true, mode: 'real', autoSortNewFiles: false });
    expect(title()).toBe('Desktop');
  });

  it('turns on automatic sorting only for someone who picks it', async () => {
    await open('win32');
    await press('Continue');
    await press('Sweep');
    await press('Continue');
    expect(title()).toMatch(/^When should/); // Windows has no access step
    await act(async () => host.querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click());
    await press('Done');
    expect(settings).toMatchObject({ mode: 'real', autoSortNewFiles: true, clutterWatchdog: true });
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
    await press('Continue');
    await press('Sweep');
    await press('Continue');
    await press('Allow…');
    expect(host.textContent).toContain('Not allowed yet');
    expect(button('Continue')!.disabled).toBe(true);
    await press('Not Now');
    expect(settings).toMatchObject({ onboardingDone: true, mode: 'sandbox' });
  });

  it('keeps up when Undo is pressed on the companion instead', async () => {
    await open('darwin');
    await press('Continue');
    await press('Sweep');
    await act(async () => desktopListeners.forEach((l) => l({ reason: 'undo' })));
    expect(title()).toBe('Back where it was');
  });

  it('can be replayed, and puts you back on your own Desktop if you skip', async () => {
    await open('darwin', { onboardingDone: true, mode: 'real', autoSortNewFiles: true });
    expect(title()).toBe('Desktop');
    await act(async () => showView('welcome'));
    await press('Continue');
    expect(settings.mode).toBe('sandbox');
    await press('Skip Setup');
    expect(settings).toMatchObject({ mode: 'real', autoSortNewFiles: true });
  });
});
