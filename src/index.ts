import { createClock } from "./clock.js";

export { createClock } from "./clock.js";
export type { Clock } from "./clock.js";
export { TaskMode } from "./types.js";
export type {
  Alignment,
  ClockOptions,
  EveryOptions,
  LatencyInfo,
  Tick,
  TickHandler,
  Unsubscribe,
} from "./types.js";
export type { DurationInput, DurationObject } from "./duration.js";

/**
 * Shared default clock backing the top-level helpers. Uses autoStart, so it
 * holds no timer until something subscribes.
 */
export const defaultClock = createClock();

// Bound to the default clock. The factory returns closures (no `this`), so
// these can be imported and called as free functions.
export const every = defaultClock.every;
export const everySecond = defaultClock.everySecond;
export const everyMinute = defaultClock.everyMinute;
export const everyHour = defaultClock.everyHour;
export const everyDay = defaultClock.everyDay;
export const onTick = defaultClock.onTick;
export const start = defaultClock.start;
export const stop = defaultClock.stop;
