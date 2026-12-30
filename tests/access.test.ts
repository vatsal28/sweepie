import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: {}, ipcMain: {}, shell: {} }));

const realPlatform = process.platform;
const setPlatform = (value: string) => Object.defineProperty(process, 'platform', { value });
const refusal = Object.assign(new Error('EPERM: operation not permitted, scandir'), { code: 'EPERM' });

afterEach(() => setPlatform(realPlatform));

describe('when macOS refuses access to the Desktop', () => {
  it('says where to allow it instead of showing the system error', async () => {
    const { explainReadError } = await import('../src/main/access');
    setPlatform('darwin');
    expect(explainReadError(refusal).message).toContain('Files & Folders');
  });

  it('leaves other errors as they are', async () => {
    const { explainReadError } = await import('../src/main/access');
    setPlatform('win32');
    expect(explainReadError(refusal)).toBe(refusal);
  });
});
