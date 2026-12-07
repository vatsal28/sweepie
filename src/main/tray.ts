import { Menu, Tray, nativeImage } from 'electron';

/**
 * Generates a crisp 32x32 cute kawaii Mochi tray icon directly from RGBA pixels
 * so Sweepie has zero broken icon paths in dev or packaged builds.
 */
function buildKawaiiTrayIcon(): Electron.NativeImage {
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  const cx = 15.5;
  const cy = 16;

  const isMac = process.platform === 'darwin';

  const setPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    // Electron nativeImage.createFromBuffer uses RGBA on macOS and BGRA on Windows
    if (isMac) {
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = a;
    } else {
      buf[idx] = b;
      buf[idx + 1] = g;
      buf[idx + 2] = r;
      buf[idx + 3] = a;
    }
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= 13.5) {
        if (dist >= 11.8) {
          // Soft coral-pink rim
          setPx(x, y, 244, 114, 182, 255);
        } else {
          // Creamy pastel body
          setPx(x, y, 255, 241, 246, 255);
        }
      }

      // Cute eyes
      const leftEye = Math.hypot(x - 11.5, y - 15) <= 1.8;
      const rightEye = Math.hypot(x - 19.5, y - 15) <= 1.8;
      if (leftEye || rightEye) {
        setPx(x, y, 58, 42, 66, 255);
      }

      // Rosy cheeks
      const leftCheek = Math.hypot(x - 8.5, y - 18.2) <= 2.1;
      const rightCheek = Math.hypot(x - 22.5, y - 18.2) <= 2.1;
      if (leftCheek || rightCheek) {
        setPx(x, y, 255, 166, 193, 255);
      }

      // Tiny sparkle on top-right
      if ((x === 25 && y >= 3 && y <= 7) || (y === 5 && x >= 23 && x <= 27)) {
        setPx(x, y, 251, 191, 36, 255);
      }
    }
  }

  return nativeImage.createFromBuffer(
    buf,
    isMac ? { width: size, height: size, scaleFactor: 2 } : { width: size, height: size }
  );
}

export interface TrayCallbacks {
  onQuickSweep: () => void;
  onUndoLastSweep: () => void;
  onOpenPanel: () => void;
  onSummon: () => void;
  onSpawnDustBunny: () => void;
  onToggleQuietMode: () => void;
  onSwitchCharacter: (id: string) => void;
  onResetSandbox: () => void;
  onQuit: () => void;
}

export function createAppTray(callbacks: TrayCallbacks): Tray {
  const tray = new Tray(buildKawaiiTrayIcon());
  tray.setToolTip('Sweepie — Cute Desktop Organizer');

  const menu = Menu.buildFromTemplate([
    { label: '🧹 Quick Sweep Desktop', click: callbacks.onQuickSweep },
    { label: '↩️ Full Undo Last Sweep', click: callbacks.onUndoLastSweep },
    { type: 'separator' },
    { label: '⚙️ Open Sweepie Dashboard', click: callbacks.onOpenPanel },
    { label: 'Summon Companion ✨', click: callbacks.onSummon },
    { label: 'Spawn Dust Bunny 🐰', click: callbacks.onSpawnDustBunny },
    { label: 'Toggle Quiet / Nap Mode 🌙', click: callbacks.onToggleQuietMode },
    { type: 'separator' },
    {
      label: 'Switch Companion',
      submenu: [
        {
          label: 'Harry Potter (Gryffindor Wizard ⚡)',
          click: () => callbacks.onSwitchCharacter('harry')
        },
        {
          label: 'Mochi (Kawaii Roomba)',
          click: () => callbacks.onSwitchCharacter('mochi')
        },
        {
          label: 'Neko (Tidy Cat + Duster)',
          click: () => callbacks.onSwitchCharacter('neko')
        },
        {
          label: 'Dexter (Forensic Neat-Freak)',
          click: () => callbacks.onSwitchCharacter('dexter')
        },
        {
          label: 'Elliot (Mr. Robot Hacker)',
          click: () => callbacks.onSwitchCharacter('elliot')
        },
        {
          label: 'Byte (Astro / WALL-E Droid)',
          click: () => callbacks.onSwitchCharacter('byte')
        },
        {
          label: 'Clippy (Redeemed Paperclip)',
          click: () => callbacks.onSwitchCharacter('clippy')
        }
      ]
    },
    { label: 'Reset Mock Sandbox Desktop', click: callbacks.onResetSandbox },
    { type: 'separator' },
    { label: 'Quit Sweepie', click: callbacks.onQuit }
  ]);

  tray.setContextMenu(menu);
  if (process.platform !== 'darwin') {
    tray.on('click', callbacks.onOpenPanel);
  }
  return tray;
}
