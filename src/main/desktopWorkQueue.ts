/**
 * Sweeps, auto-sorts and undos all move the same files, so only one may run at a time.
 */
export class DesktopWorkQueue {
  private readonly jobs = new Set<AbortController>();
  private tail: Promise<unknown> = Promise.resolve();

  get busy(): boolean {
    return this.jobs.size > 0;
  }

  /** Asks every running and waiting job to stop. */
  stopAll(): void {
    for (const job of this.jobs) job.abort();
  }

  /** Runs `work` once all earlier jobs have finished. */
  run<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const job = new AbortController();
    this.jobs.add(job);
    const result = this.tail.then(() => work(job.signal)).finally(() => this.jobs.delete(job));
    this.tail = result.catch(() => undefined);
    return result;
  }

  /** Runs `work` once nothing else is running or waiting, so it never delays the user. */
  async runWhenIdle<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    while (this.busy) await this.tail;
    return this.run(work);
  }
}
