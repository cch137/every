import { TaskMode } from "./types.js";
import type { EveryOptions, Tick, TickHandler } from "./types.js";

/**
 * Wrap a handler with dispatch mode, overlap guard, and error isolation, so a
 * single misbehaving subscription can never break the scheduler loop.
 */
export function wrapHandler(
  handler: TickHandler,
  options: EveryOptions = {},
): (tick: Tick) => void {
  const mode = options.mode ?? TaskMode.Sync;
  let running = false;

  const handleError = (error: unknown) => {
    if (options.onError) {
      options.onError(error);
      return;
    }
    if (mode === TaskMode.Sync) throw error;
    // Surface as an unhandled error without blocking the scheduler.
    queueMicrotask(() => {
      throw error;
    });
  };

  const run = (tick: Tick) => {
    if (options.preventOverlap && running) return;
    try {
      const result = handler(tick);
      if (result && typeof (result as Promise<void>).then === "function") {
        running = true;
        (result as Promise<void>).catch(handleError).finally(() => {
          running = false;
        });
      }
    } catch (error) {
      handleError(error);
    }
  };

  return (tick: Tick) => {
    switch (mode) {
      case TaskMode.Sync:
        run(tick);
        break;
      case TaskMode.MicroTask:
        queueMicrotask(() => run(tick));
        break;
      case TaskMode.MacroTask:
        setTimeout(() => run(tick), 0);
        break;
    }
  };
}
