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
  UndoResult,
  UndoSession
} from '../src/core/types';
import { DEFAULT_SETTINGS } from '../src/core/config';
import { PanelApp } from '../src/renderer/panel/PanelApp';

const MB = 1024 * 1024;

function action(
  id: string,
  kind: SweepAction['kind'],
  fileName: string,
  sizeBytes: number,
  selected: boolean
): SweepAction {
  return {
    id,
    kind,
    fileName,
    sizeBytes,
    selected,
    sourcePath: `/d/${fileName}`,
    isDirectory: false,
    reason: ''
  };
}

const PLAN: SweepPlan = {
  scanId: 'scan',
  rootDir: '/d',
  isSandbox: false,
  scannedAt: '',
  totalEntries: 3,
  skippedCount: 0,
  usedRealIconCoords: true,
  reclaimableBytes: 0,
  actions: [
    action('dup', 'duplicate', 'Lease (1).pdf', 2 * MB, true),
    action('sort', 'sort', 'Lease.pdf', 7 * MB, true),
    action('old', 'trash-suggestion', 'Zoom.pkg', 40 * MB, false)
  ]
};

let root: Root;
let host: HTMLElement;
let saved: SweepSettings[];
let undoSession: () => Promise<UndoResult>;
let executeSweep: () => Promise<UndoSession>;
let emitDesktopChange: (event: DesktopChangeEvent) => void;
let emitProgress: (event: SweepProgressEvent) => void;
let showView: (view: string) => void;

const row = (fileName: string) =>
  [...host.querySelectorAll('.action-row')].find((r) => r.textContent?.includes(fileName))!;
const isTicked = (fileName: string) => row(fileName).classList.contains('checked');
const click = (el: Element) =>
  act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
const summary = () => host.querySelector('.sweep-summary')!.textContent;
const openView = (name: string) =>
  click([...host.querySelectorAll('.sidebar nav button')].find((b) => b.textContent === name)!);

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  saved = [];
  const unsubscribe = () => undefined;
  window.sweepie = {
    platform: 'darwin',
    getSettings: async () => ({ ...DEFAULT_SETTINGS, onboardingDone: true, mode: 'real' }),
    saveSettings: async (next: SweepSettings) => {
      saved.push(next);
      return next;
    },
    scanDesktop: async () => PLAN,
    listHistory: async () => [],
    listCustomCharacters: async () => [],
    onSweepProgress: (listener: typeof emitProgress) => {
      emitProgress = listener;
      return unsubscribe;
    },
    onSettingsChanged: () => unsubscribe,
    getFileIcons: async (paths: string[]) => Object.fromEntries(paths.map((p) => [p, `icon:${p}`])),
    onShowView: (listener: typeof showView) => {
      showView = listener;
      return unsubscribe;
    },
    undoSession: async () => undoSession(),
    executeSweep: async () => executeSweep(),
    onDesktopChanged: (listener: typeof emitDesktopChange) => {
      emitDesktopChange = listener;
      return unsubscribe;
    }
  } as unknown as typeof window.sweepie;

  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(createElement(PanelApp)));
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('Reminders', () => {
  const button = (text: string) =>
    [...host.querySelectorAll('button')].find((b) => b.textContent === text)!;
  const lastSaved = () => saved.at(-1)!.reminders;

  beforeEach(async () => {
    // jsdom has no showModal
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    await openView('Reminders');
  });

  it('has one for water that only needs switching on', async () => {
    expect(host.querySelector('.reminder-text')!.textContent).toBe('Drink some waterEvery hour');
    await click(host.querySelector('[role="switch"]')!);
    expect(lastSaved()).toMatchObject([{ id: 'water', isOn: true }]);
  });

  it('adds your own at a set time, then deletes it', async () => {
    await click(button('Add Reminder'));
    await click(button('Add'));
    expect(host.querySelector('.sheet [role="alert"]')!.textContent).toBe(
      'Say what to remind you about.'
    );
    expect(saved).toEqual([]);

    host.querySelector<HTMLInputElement>('.sheet [name="text"]')!.value = 'Take a walk';
    const repeat = host.querySelector<HTMLSelectElement>('.sheet select')!;
    repeat.value = 'daily';
    await act(async () => repeat.dispatchEvent(new Event('change', { bubbles: true })));
    host.querySelector<HTMLInputElement>('.sheet [name="time"]')!.value = '15:30';
    await click(button('Add'));
    expect(lastSaved()[1]).toMatchObject({
      text: 'Take a walk',
      isOn: true,
      when: { kind: 'daily', time: '15:30' }
    });
    expect(host.querySelector('.sheet')).toBeNull();

    await click(host.querySelector('[aria-label="Edit Take a walk"]')!);
    await click(button('Delete'));
    expect(lastSaved()).toMatchObject([{ id: 'water' }]);
  });
});

describe('Tidy list', () => {
  it('toggles a file once whether you click its name or its checkbox', async () => {
    // A <label> row re-fires the click on its checkbox, which toggles the file straight back in a
    // real browser. act() batches both clicks and hides that, so count the clicks themselves.
    let clicks = 0;
    row('Lease (1).pdf').addEventListener('click', () => clicks++);

    expect(isTicked('Lease (1).pdf')).toBe(true);
    await click(row('Lease (1).pdf').querySelector('.action-filename')!);
    expect(isTicked('Lease (1).pdf')).toBe(false);
    expect(clicks).toBe(1);
    await click(row('Lease (1).pdf').querySelector('.checkbox-btn')!);
    expect(isTicked('Lease (1).pdf')).toBe(true);
    expect(clicks).toBe(2);
  });

  it('says what a sweep will do and keeps up as you check files', async () => {
    expect(summary()).toBe('1 file into folders, 1 to the Trash (2.0 MB)');
    await click(row('Zoom.pkg').querySelector('.checkbox-btn')!);
    expect(summary()).toBe('1 file into folders, 2 to the Trash (42 MB)');
  });

  it('checks and unchecks a whole group from its header', async () => {
    const header = host.querySelector('.file-group-header')!;
    await click(header);
    expect(isTicked('Lease (1).pdf')).toBe(false);
    expect(header.querySelector('.checkbox-btn')!.getAttribute('aria-checked')).toBe('false');
    await click(header.querySelector('.checkbox-btn')!);
    expect(isTicked('Lease (1).pdf')).toBe(true);
  });

  it('ignores a slow scan of the desktop you just switched away from', async () => {
    let finishSlowScan!: (plan: SweepPlan) => void;
    window.sweepie.scanDesktop = () => new Promise((resolve) => (finishSlowScan = resolve));
    await click(host.querySelector('[aria-label="Look again"]')!);
    window.sweepie.scanDesktop = async () => ({
      ...PLAN,
      isSandbox: true,
      actions: [action('p', 'sort', 'Practice.pdf', MB, true)]
    });
    await click([...host.querySelectorAll('.segmented button')][1]);
    await act(async () => finishSlowScan(PLAN));
    expect(host.querySelectorAll('.action-row')).toHaveLength(1);
    expect(row('Practice.pdf')).toBeTruthy();
  });

  it('shows the icon the system uses for each file', () => {
    expect(row('Lease.pdf').querySelector('img')!.getAttribute('src')).toBe('icon:/d/Lease.pdf');
  });

  it('names the file a sweep had to leave behind', async () => {
    executeSweep = async () => {
      const session = {
        records: [
          { actionId: 'dup', kind: 'duplicate', sourcePath: '/d/Lease (1).pdf', status: 'trashed' },
          { actionId: 'sort', kind: 'sort', sourcePath: '/d/Lease.pdf', status: 'failed' }
        ]
      } as UndoSession;
      emitProgress({ phase: 'finished', currentIndex: 2, total: 2, session });
      return session;
    };
    await click(host.querySelector('.sweep-bar .btn-default')!);
    expect(host.querySelector('.notice-problem p')!.textContent).toBe(
      '“Lease.pdf” couldn’t be moved.'
    );
    expect(host.querySelector('.toolbar-title p')!.textContent).toBe('1 file put away');
  });

  it('keeps a failed sweep on screen, without the wrapper Electron adds', async () => {
    executeSweep = async () => {
      throw new Error("Error invoking remote method 'sweepie:execute-sweep': Error: Disk is full.");
    };
    await click(host.querySelector('.sweep-bar .btn-default')!);
    expect(host.querySelector('[role="alert"] p')!.textContent).toBe('Disk is full.');
  });
});

describe('history', () => {
  it('says which files an undo could not bring back', async () => {
    window.sweepie.listHistory = async () => [
      {
        sessionId: 's',
        rootDir: '/d',
        isSandbox: false,
        executedAt: '2026-12-01T10:00:00Z',
        createdDirs: [],
        records: [{ actionId: 'a', kind: 'sort', sourcePath: '/d/a', status: 'moved' }]
      }
    ];
    undoSession = async () => ({
      sessionId: 's',
      restoredCount: 1,
      restoredTrashCount: 0,
      restoredIconPosCount: 0,
      trashedNoteCount: 2,
      errors: []
    });
    const session = {
      records: [{ actionId: 'sort', kind: 'sort', sourcePath: '/d/Lease.pdf', status: 'moved' }]
    } as UndoSession;
    await act(async () =>
      emitProgress({ phase: 'finished', currentIndex: 1, total: 1, session })
    );
    expect(host.textContent).toContain('Line up the icons');
    await openView('History');
    await click(host.querySelector('.history-row .btn')!);
    expect(host.querySelector('[role="alert"] p')!.textContent).toBe(
      '2 files may still be in the Trash.'
    );
    await openView('Desktop');
    expect(host.textContent).not.toContain('Line up the icons');
  });
});

describe('Settings… in the menu bar', () => {
  it('opens the settings view', async () => {
    await act(async () => showView('settings'));
    expect(host.querySelector('h1')!.textContent).toBe('Settings');
  });
});

describe('desktop change messages', () => {
  const message = () => host.querySelector('[role="status"]')!.textContent;

  it('describes an auto-sort instead of announcing a file called "auto-sort"', async () => {
    await act(async () => emitDesktopChange({ reason: 'auto-sort', movedCount: 2 }));
    expect(message()).toBe('2 new files put away');
  });

  it('still announces a real new file, even one named like an internal event', async () => {
    await act(async () => emitDesktopChange({ reason: 'new-file', fileName: 'undo', filePath: '/desktop/undo' }));
    expect(message()).toBe('New file: undo');
  });
});

describe('number settings', () => {
  const field = () =>
    [...host.querySelectorAll('.number-row')]
      .find((r) => r.textContent?.includes('larger than'))!
      .querySelector('input')!;

  /** Replaces the value the way select-all + typing does, one keystroke at a time. */
  async function type(text: string): Promise<void> {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => field().focus());
    for (let i = 0; i < text.length; i++) {
      await act(async () => {
        setValue.call(field(), i === 0 ? text[0] : field().value + text[i]);
        field().dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
  }
  const leaveField = () => act(async () => field().blur());

  beforeEach(async () => {
    await openView('Settings');
  });

  it('keeps the number you typed', async () => {
    await type('500');
    await leaveField();
    expect(field().value).toBe('500');
    expect(saved.at(-1)?.largeFileMb).toBe(500);
  });

  it('survives clicking another setting straight after typing', async () => {
    const folders = [...host.querySelectorAll('.switch-row')]
      .find((r) => r.textContent?.includes('existing folders'))!
      .querySelector('input')!;
    await type('500');
    await act(async () => {
      field().blur();
      folders.click();
    });
    expect(saved.at(-1)).toMatchObject({ largeFileMb: 500, ignoreExistingFolders: false });
    expect(field().value).toBe('500');
  });

  it('applies the minimum only once you finish typing', async () => {
    await type('3');
    expect(field().value).toBe('3');
    await leaveField();
    expect(field().value).toBe('10');
    expect(saved.at(-1)?.largeFileMb).toBe(10);
  });
});
