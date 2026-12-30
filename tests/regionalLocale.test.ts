import { expect, it } from 'vitest';
import { toRegionalLocale } from '../src/core/regionalLocale';

it('writes times the way the person’s region and clock setting do', () => {
  const time = (locale?: string) =>
    new Date(2026, 0, 5, 15, 30).toLocaleTimeString(locale, { timeStyle: 'short' });

  expect(toRegionalLocale('en-US@rg=iezzzz')).toBe('en-IE'); // A Mac in English, set to Ireland
  expect(time(toRegionalLocale('en-US@rg=iezzzz'))).toBe('15:30');
  expect(time(toRegionalLocale('en-US'))).toMatch(/^3:30\sPM$/);
  expect(time(toRegionalLocale('en-US', 'h23'))).toBe('15:30');
  expect(toRegionalLocale('de_DE')).toBe('de-DE');
  expect(toRegionalLocale('not a locale')).toBeUndefined();
});
