/** Mac buttons and menus capitalize each word. Windows ones only capitalize the first. */
export function nativeLabel(label: string, isWindows: boolean): string {
  if (!isWindows) return label;
  return label.replace(/ (\w+)/g, (word) => (word === ' Sweepie' ? word : word.toLowerCase()));
}
