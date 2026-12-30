import { nativeImage, screen, Tray, type Menu } from 'electron';

type Color = [red: number, green: number, blue: number];

/** Draws an icon by asking for the color at each point of a 36 x 36 grid, with smooth edges. */
function drawIcon(
  size: number,
  colorAt: (x: number, y: number) => Color | null
): Buffer {
  const samples = 4;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0];
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const color = colorAt(
            ((x + (sx + 0.5) / samples) * 36) / size,
            ((y + (sy + 0.5) / samples) * 36) / size
          );
          if (!color) continue;
          const [red, green, blue] = color;
          // createFromBuffer reads BGRA, already multiplied by alpha
          sum[0] += blue;
          sum[1] += green;
          sum[2] += red;
          sum[3] += 255;
        }
      }
      sum.forEach((total, i) => (buf[(y * size + x) * 4 + i] = Math.round(total / samples ** 2)));
    }
  }
  return buf;
}

type Part = 'body' | 'eye' | 'bumper';

/** Mochi seen from the front. `grow` thickens the outline. */
function mochiPart(x: number, y: number, grow = 0): Part | null {
  const inEye = Math.abs(Math.abs(x - 18) - 5.5) <= 1.6 && y >= 14.5 && y <= 19.5;
  if (inEye) return 'eye';
  if (y <= 23 + grow && ((x - 18) / (14.5 + grow)) ** 2 + ((y - 23) / (16.5 + grow)) ** 2 <= 1) {
    return 'body';
  }
  const inBumper =
    y >= 25.5 - grow &&
    y <= 30 + grow &&
    Math.abs(x - 18) <= 15.5 + grow - Math.max(0, y - 28.5);
  return inBumper ? 'bumper' : null;
}

/**
 * Mochi's silhouette as a macOS template image: black plus alpha only, so the menu bar can tint it
 * for light, dark and highlighted states like every other icon there.
 */
function buildTemplateTrayIcon(): Electron.NativeImage {
  const size = 36; // 18pt at 2x
  const buf = drawIcon(size, (x, y) => {
    const part = mochiPart(x, y);
    return part && part !== 'eye' ? [0, 0, 0] : null;
  });
  const icon = nativeImage.createFromBuffer(buf, { width: size, height: size, scaleFactor: 2 });
  icon.setTemplateImage(true);
  return icon;
}

const MOCHI_COLORS: Record<Part, Color> = {
  body: [255, 246, 232],
  eye: [74, 47, 53],
  bumper: [240, 143, 170]
};
const OUTLINE: Color = [74, 47, 53];

/** Drawn at the exact size Windows shows, since scaling an icon this small blurs it. */
function buildColorTrayIcon(scaleFactor: number): Electron.NativeImage {
  const size = Math.round(16 * scaleFactor);
  const buf = drawIcon(size, (x, y) => {
    const part = mochiPart(x, y);
    if (part) return MOCHI_COLORS[part];
    // The outline keeps Mochi visible on a light taskbar
    return mochiPart(x, y, 2.2) ? OUTLINE : null;
  });
  return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

export function createAppTray(buildMenu: () => Promise<Menu>, openPanel: () => void): Tray {
  const isMac = process.platform === 'darwin';
  const buildIcon = () =>
    isMac ? buildTemplateTrayIcon() : buildColorTrayIcon(screen.getPrimaryDisplay().scaleFactor);
  const tray = new Tray(buildIcon());
  tray.setToolTip('Sweepie');

  // Built on demand so the ticks always match the current settings
  const showMenu = () => void buildMenu().then((menu) => tray.popUpContextMenu(menu));
  tray.on('click', isMac ? showMenu : openPanel);
  tray.on('right-click', showMenu);
  if (!isMac) {
    screen.on('display-metrics-changed', () => {
      if (!tray.isDestroyed()) tray.setImage(buildIcon());
    });
  }
  return tray;
}
