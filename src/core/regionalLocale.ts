/** Hands the locale to the pages when their windows are made. */
export const LOCALE_ARGUMENT = '--sweepie-locale=';

/**
 * Turns the system's locale into one that writes dates and times the way the person chose.
 * A Mac set to English and Ireland reports "en-US@rg=iezzzz", which Intl can't read.
 */
export function toRegionalLocale(
  systemLocale: string,
  hourCycle?: 'h12' | 'h23'
): string | undefined {
  const [language, extras = ''] = systemLocale.replace(/_/g, '-').split('@');
  const region = /\brg=([a-z]{2})/i.exec(extras)?.[1].toUpperCase();
  try {
    return new Intl.Locale(language, {
      ...(region && { region }),
      ...(hourCycle && { hourCycle })
    }).toString();
  } catch {
    return undefined;
  }
}
