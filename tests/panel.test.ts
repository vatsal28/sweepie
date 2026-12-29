// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  DesktopChangeEvent,
  SweepAction,
  SweepPlan,
  SweepSettings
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
let emitDesktopChange: (event: DesktopChangeEvent) => void;

const row = (fileName: string) =>
  [...host.querySelectorAll('.action-row')].find((r) => r.textContent?.includes(fileName))!;
const isTicked = (fileName: string) => row(fileName).classList.contains('checked');
const click = (el: Element) =>
  act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
const metric = (label: string) =>
  [...host.querySelectorAll('.metric')].find((m) => m.textContent?.includes(label))!
    .querySelector('.metric-num')!.textContent;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  saved = [];
  const unsubscribe = () => undefined;
  window.sweepie = {
    platform: 'darwin',
    getSettings: async () => ({ ...DEFAULT_SETTINGS, mode: 'real' }),
    saveSettings: async (next: SweepSettings) => {
      saved.push(next);
      return next;
    },
    scanDesktop: async () => PLAN,
    listHistory: async () => [],
    listCustomCharacters: async () => [],
    onSweepProgress: () => unsubscribe,
    onSettingsChanged: () => unsubscribe,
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

  it('shows reclaimable space for ticked Trash items and updates as you tick', async () => {
    expect(metric('Reclaimable')).toBe('2.0 MB');
    await click(row('Zoom.pkg').querySelector('.checkbox-btn')!);
    expect(metric('Reclaimable')).toBe('42 MB');
  });
});

describe('desktop change toasts', () => {
  const toast = () => host.querySelector('.toast-banner')?.textContent ?? null;

  it('describes an auto-sort instead of announcing a file called "auto-sort"', async () => {
    await act(async () => emitDesktopChange({ reason: 'auto-sort', movedCount: 2 }));
    expect(toast()).toBe('Auto-sorted 2 new files.');
  });

  it('still announces a real new file, even one named like an internal event', async () => {
    await act(async () => emitDesktopChange({ reason: 'new-file', fileName: 'undo' }));
    expect(toast()).toContain('"undo"');
  });
});

describe('number settings', () => {
  const field = () =>
    [...host.querySelectorAll('.number-row')]
      .find((r) => r.textContent?.includes('Large untouched files'))!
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
    await click([...host.querySelectorAll('.panel-tabs button')][3]);
  });

  it('keeps the number you typed', async () => {
    await type('500');
    await leaveField();
    expect(field().value).toBe('500');
    expect(saved.at(-1)?.largeFileMb).toBe(500);
  });

  it('survives clicking another setting straight after typing', async () => {
    const sound = [...host.querySelectorAll('.toggle-row')]
      .find((r) => r.textContent?.includes('Sound effects'))!
      .querySelector('input')!;
    await type('500');
    await act(async () => {
      field().blur();
      sound.click();
    });
    expect(saved.at(-1)).toMatchObject({ largeFileMb: 500, soundEnabled: false });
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
