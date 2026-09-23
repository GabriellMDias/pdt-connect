// One queue for all dashboard components. Waiting work is cancelled before it
// reaches fetch; aborting an in-flight fetch also releases its browser slot.
export function createRequestQueue(concurrency = 2) {
  let running = 0;
  const waiting: Array<() => void> = [];
  return async function queued<T>(
    signal: AbortSignal,
    request: () => Promise<T>,
  ): Promise<T> {
    signal.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      const start = () => {
        signal.removeEventListener("abort", abort);
        running++;
        resolve();
      };
      const abort = () => {
        const index = waiting.indexOf(start);
        if (index >= 0) waiting.splice(index, 1);
        reject(new DOMException("Aborted", "AbortError"));
      };
      if (running < concurrency) start();
      else {
        waiting.push(start);
        signal.addEventListener("abort", abort, { once: true });
      }
    });
    try {
      signal.throwIfAborted();
      return await request();
    } finally {
      running--;
      waiting.shift()?.();
    }
  };
}

export const queueDashboardRequest = createRequestQueue(2);
