import { toMs } from "./duration.js";
import type { DurationInput } from "./duration.js";
import { wrapHandler } from "./listener.js";
import type {
  ClockOptions,
  EveryOptions,
  Tick,
  TickHandler,
  Unsubscribe,
} from "./types.js";

const SECOND = 1_000;
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const DEFAULT_LATENCY_THRESHOLD = 1_500;

interface Subscription {
  readonly intervalMs: number;
  readonly relative: boolean;
  readonly run: (tick: Tick) => void;
  /** Next scheduled fire time (epoch ms). */
  next: number;
  /** Last fire time (epoch ms); 0 until the first fire. */
  last: number;
  seq: number;
}

export interface Clock {
  /** Subscribe to a recurring interval. Returns an unsubscribe function. */
  every(
    interval: DurationInput,
    handler: TickHandler,
    options?: EveryOptions,
  ): Unsubscribe;
  everySecond(handler: TickHandler, options?: EveryOptions): Unsubscribe;
  everyMinute(handler: TickHandler, options?: EveryOptions): Unsubscribe;
  everyHour(handler: TickHandler, options?: EveryOptions): Unsubscribe;
  everyDay(handler: TickHandler, options?: EveryOptions): Unsubscribe;
  /** Start the timer (no-op under autoStart, or if already started). */
  start(): void;
  /** Stop the timer. Subscriptions stay registered and resume on `start()`. */
  stop(): void;
  /** Number of active subscriptions. */
  readonly size: number;
}

/** Next wall-clock boundary (epoch multiple of `intervalMs`) strictly after `now`. */
function nextWallBoundary(now: number, intervalMs: number): number {
  return Math.floor(now / intervalMs) * intervalMs + intervalMs;
}

/**
 * Create an isolated scheduler. A single timer always sleeps until the nearest
 * upcoming boundary across all subscriptions — no per-second polling — and is
 * re-armed from `Date.now()` on every wake, so it self-corrects for drift. If
 * the loop is delayed past several boundaries (sleep, blocked event loop), each
 * subscription fires once and re-anchors to the next boundary (no replay).
 */
export function createClock(options: ClockOptions = {}): Clock {
  const subs = new Set<Subscription>();
  const latencyThreshold = options.latencyThreshold ?? DEFAULT_LATENCY_THRESHOLD;
  let started = options.autoStart !== false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const schedule = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (!started || subs.size === 0) return;
    let min = Infinity;
    for (const sub of subs) if (sub.next < min) min = sub.next;
    timer = setTimeout(fire, Math.max(0, min - Date.now()));
  };

  const fire = (): void => {
    timer = null;
    const now = Date.now();

    let earliest = Infinity;
    const due: Subscription[] = [];
    for (const sub of subs) {
      if (sub.next <= now) {
        due.push(sub);
        if (sub.next < earliest) earliest = sub.next;
      }
    }

    if (options.onLatency && due.length > 0) {
      const lateBy = now - earliest;
      if (lateBy > latencyThreshold) {
        options.onLatency({ scheduled: earliest, actual: now, lateBy });
      }
    }

    for (const sub of due) {
      const delta = sub.last === 0 ? sub.intervalMs : now - sub.last;
      sub.last = now;
      sub.seq += 1;
      sub.next = sub.relative
        ? now + sub.intervalMs
        : nextWallBoundary(now, sub.intervalMs);
      sub.run({ t: now, delta, seq: sub.seq });
    }

    schedule();
  };

  const every = (
    interval: DurationInput,
    handler: TickHandler,
    opts: EveryOptions = {},
  ): Unsubscribe => {
    const intervalMs = toMs(interval);
    const relative = opts.align === "relative";
    const now = Date.now();
    const sub: Subscription = {
      intervalMs,
      relative,
      run: wrapHandler(handler, opts),
      next: relative ? now + intervalMs : nextWallBoundary(now, intervalMs),
      last: 0,
      seq: 0,
    };
    subs.add(sub);
    schedule();
    return () => {
      if (subs.delete(sub)) schedule();
    };
  };

  return {
    every,
    everySecond: (handler, opts) => every(SECOND, handler, opts),
    everyMinute: (handler, opts) => every(MINUTE, handler, opts),
    everyHour: (handler, opts) => every(HOUR, handler, opts),
    everyDay: (handler, opts) => every(DAY, handler, opts),
    start: () => {
      if (started) return;
      started = true;
      schedule();
    },
    stop: () => {
      started = false;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    get size() {
      return subs.size;
    },
  };
}
