import { describe, expect, it } from 'vitest';
import { DesktopWorkQueue } from '../src/main/desktopWorkQueue';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('DesktopWorkQueue', () => {
  it('runs one job at a time and stays busy until the last one is done', async () => {
    const queue = new DesktopWorkQueue();
    const log: string[] = [];
    const [a, b] = [deferred(), deferred()];
    const first = queue.run(async () => {
      log.push('a starts');
      await a.promise;
      log.push('a ends');
    });
    const second = queue.run(async () => {
      log.push('b starts');
      await b.promise;
    });

    await settle();
    expect(log).toEqual(['a starts']);
    a.resolve();
    await first;
    await settle();
    expect(log).toEqual(['a starts', 'a ends', 'b starts']);
    expect(queue.busy).toBe(true);
    b.resolve();
    await second;
    expect(queue.busy).toBe(false);
  });

  it('stops running and waiting jobs, but not ones added later', async () => {
    const queue = new DesktopWorkQueue();
    const aborted: boolean[] = [];
    const job = async (signal: AbortSignal) => {
      await settle();
      aborted.push(signal.aborted);
    };
    const before = [queue.run(job), queue.run(job)];
    queue.stopAll();
    await Promise.all([...before, queue.run(job)]);
    expect(aborted).toEqual([true, true, false]);
  });

  it('holds background jobs back until everything else is done, even work requested later', async () => {
    const queue = new DesktopWorkQueue();
    const log: string[] = [];
    const sweep = deferred();
    const sweeping = queue.run(() => sweep.promise);
    const autoSort = queue.runWhenIdle(async () => log.push('auto-sort'));
    const undo = queue.run(async () => {
      await settle();
      log.push('undo');
    });
    sweep.resolve();
    await Promise.all([sweeping, autoSort, undo]);
    expect(log).toEqual(['undo', 'auto-sort']);
  });

  it('keeps going after a job fails', async () => {
    const queue = new DesktopWorkQueue();
    await expect(queue.run(() => Promise.reject(new Error('nope')))).rejects.toThrow('nope');
    expect(queue.busy).toBe(false);
    await expect(queue.run(async () => 'ok')).resolves.toBe('ok');
  });
});
