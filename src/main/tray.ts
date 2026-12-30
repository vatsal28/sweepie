import { nativeImage, Tray, type Menu } from 'electron';

/**
 * Mochi's silhouette as a macOS template image: black plus alpha only, so the menu bar can tint it
 * for light, dark and highlighted states like every other icon there.
 */
function buildTemplateTrayIcon(): Electron.NativeImage {
  const size = 36; // 18pt at 2x
  const samples = 4;
  const buf = Buffer.alloc(size * size * 4);

  const isInk = (x: number, y: number): boolean => {
    const inDome = y <= 23 && ((x - 18) / 14.5) ** 2 + ((y - 23) / 16.5) ** 2 <= 1;
    const inBumper = y >= 25.5 && y <= 30 && Math.abs(x - 18) <= 15.5 - Math.max(0, y - 28.5);
    const inEye = Math.abs(Math.abs(x - 18) - 5.5) <= 1.6 && y >= 14.5 && y <= 19.5;
    return (inDome && !inEye) || inBumper;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let hits = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          if (isInk(x + (sx + 0.5) / samples, y + (sy + 0.5) / samples)) hits++;
        }
      }
      buf[(y * size + x) * 4 + 3] = Math.round((hits / samples ** 2) * 255);
    }
  }

  const icon = nativeImage.createFromBuffer(buf, { width: size, height: size, scaleFactor: 2 });
  icon.setTemplateImage(true);
  return icon;
}

/** Full-colour Mochi for the Windows notification area. */
function buildColorTrayIcon(): Electron.NativeImage {
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  const cx = 15.5;
  const cy = 16;


  const setPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    // createFromBuffer reads BGRA on Windows
    buf[idx] = b;
    buf[idx + 1] = g;
    buf[idx + 2] = r;
    buf[idx + 3] = a;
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

    }
  }

  return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

export function createAppTray(buildMenu: () => Promise<Menu>, openPanel: () => void): Tray {
  const isMac = process.platform === 'darwin';
  const tray = new Tray(isMac ? buildTemplateTrayIcon() : buildColorTrayIcon());
  tray.setToolTip('Sweepie');

  // Built on demand so the ticks always match the current settings
  const showMenu = () => void buildMenu().then((menu) => tray.popUpContextMenu(menu));
  tray.on('click', isMac ? showMenu : openPanel);
  tray.on('right-click', showMenu);
  return tray;
}
