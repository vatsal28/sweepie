import { app, Menu, type MenuItemConstructorOptions } from 'electron';
import type { SweepSettings } from '../core/types';

const COMPANIONS = [
  ['harry', 'Harry Potter'],
  ['mochi', 'Mochi'],
  ['neko', 'Neko'],
  ['dexter', 'Dexter'],
  ['elliot', 'Elliot'],
  ['byte', 'Byte'],
  ['clippy', 'Clippy']
] as const;

export interface MenuActions {
  sweep: () => void;
  undoLastSweep: () => void;
  openPanel: () => void;
  openSettings: () => void;
  openWelcome: () => void;
  callCompanion: () => void;
  releaseDustBunny: () => void;
  toggleQuietMode: () => void;
  switchCharacter: (id: string) => void;
  resetPractice: () => void;
  quit: () => void;
}

/** The menu behind both the menu bar icon and a right-click on the companion. */
export function buildSweepieMenu(settings: SweepSettings, actions: MenuActions): Menu {
  const isPractice = settings.mode === 'sandbox';
  return Menu.buildFromTemplate([
    { label: isPractice ? 'Sweep Practice Desktop' : 'Sweep Desktop', click: actions.sweep },
    { label: 'Undo Last Sweep', click: actions.undoLastSweep },
    ...(isPractice ? [{ label: 'Reset Practice Files', click: actions.resetPractice }] : []),
    { type: 'separator' },
    {
      label: 'Companion',
      submenu: [
        ...COMPANIONS.map(
          ([id, label]): MenuItemConstructorOptions => ({
            label,
            type: 'radio',
            checked: settings.activeCharacterId === id,
            click: () => actions.switchCharacter(id)
          })
        ),
        { type: 'separator' },
        { label: 'Call Over', click: actions.callCompanion },
        { label: 'Release a Dust Bunny', click: actions.releaseDustBunny }
      ]
    },
    {
      label: 'Quiet Mode',
      type: 'checkbox',
      checked: settings.quietMode,
      click: actions.toggleQuietMode
    },
    { type: 'separator' },
    { label: 'Open Sweepie', click: actions.openPanel },
    { label: 'Settings…', click: actions.openSettings },
    { type: 'separator' },
    { label: 'Quit Sweepie', click: actions.quit }
  ]);
}

export function installApplicationMenu(actions: MenuActions): void {
  if (process.platform !== 'darwin') {
    // Frameless windows would otherwise show Electron's default menu bar
    Menu.setApplicationMenu(null);
    return;
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: app.name,
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { label: 'Settings…', accelerator: 'Command+,', click: actions.openSettings },
          { type: 'separator' },
          { role: 'services' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { label: 'Quit Sweepie', accelerator: 'Command+Q', click: actions.quit }
        ]
      },
      {
        label: 'File',
        submenu: [{ label: 'Open Sweepie', accelerator: 'Command+0', click: actions.openPanel }, { role: 'close' }]
      },
      { role: 'editMenu' },
      { role: 'windowMenu' },
      { role: 'help', submenu: [{ label: 'Welcome to Sweepie', click: actions.openWelcome }] }
    ])
  );
}
