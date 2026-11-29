/** Coalesce realtime/poll/send notifications, retaining an event arriving mid-read. */
export function createMessageSync<T>(load: () => Promise<T>, receive: (value: T) => void, failed: () => void) {
  let running: Promise<void> | null = null;
  let queued = false;
  let disposed = false;
  async function drain() {
    do {
      queued = false;
      try {
        const value = await load();
        if (!disposed) receive(value);
      } catch {
        if (!disposed) failed();
      }
    } while (queued && !disposed);
  }
  return {
    refresh() {
      if (disposed) return Promise.resolve();
      if (running) { queued = true; return running; }
      running = drain().finally(() => { running = null; });
      return running;
    },
    dispose() { disposed = true; queued = false; },
  };
}
