import { expect, it } from 'vitest';
import { nativeLabel } from '../src/core/labels';

it('capitalizes buttons and menus the way each system does', () => {
  expect(nativeLabel('Undo Last Sweep', false)).toBe('Undo Last Sweep');
  expect(nativeLabel('Undo Last Sweep', true)).toBe('Undo last sweep');
  expect(nativeLabel('Quit Sweepie', true)).toBe('Quit Sweepie');
});
