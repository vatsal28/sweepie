/** True for light accents such as yellow, where white text would be unreadable. */
function needsDarkText(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.7;
}

function applyAccentColor(color: string | null): void {
  if (!color) return;
  const { style } = document.documentElement;
  style.setProperty('--system-accent', color);
  style.setProperty('--on-system-accent', needsDarkText(color) ? '#000' : '#fff');
}

/** Follows the accent colour chosen in System Settings, including changes while Sweepie is open. */
export function followSystemLook(): void {
  document.documentElement.dataset.platform = window.sweepie.platform;
  void window.sweepie.getAccentColor().then(applyAccentColor);
  window.sweepie.onAccentColorChanged(applyAccentColor);
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
