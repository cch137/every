/** How a handler is dispatched relative to the scheduler's timer callback. */
export enum TaskMode {
  /** Run synchronously inside the timer callback (default). */
  Sync = "sync",
  /** Defer to a microtask (`queueMicrotask`). */
  MicroTask = "microtask",
  /** Defer to a macrotask (`setTimeout(…, 0)`). */
  MacroTask = "macrotask",
}

/** Payload passed to every handler invocation. Ignore it if you don't need it. */
export interface Tick {
  /** Unix epoch milliseconds at fire time (`Date.now()`). */
  readonly t: number;
  /** Milliseconds since this subscription last fired; the interval on first fire. */
  readonly delta: number;
  /** Fire count for this subscription, starting at 1. */
  readonly seq: number;
}

export type TickHandler = (tick: Tick) => void | Promise<void>;

/** Returned by every subscription; call it to cancel. */
export type Unsubscribe = () => void;

/**
 * - `wall` (default): fire on wall-clock boundaries — epoch multiples of the
 *   interval, so a 5m subscription fires at :00, :05, :10 … regardless of when
 *   it was registered.
 * - `relative`: fire every interval relative to registration, like setInterval.
 */
export type Alignment = "wall" | "relative";

export interface EveryOptions {
  mode?: TaskMode;
  /** Skip a fire if the previous async invocation is still running. */
  preventOverlap?: boolean;
  /** Handle handler errors. Without it, errors are rethrown (see {@link TaskMode}). */
  onError?: (error: unknown) => void;
  /** Boundary alignment. Default `"wall"`. */
  align?: Alignment;
}

export interface LatencyInfo {
  /** The boundary the wake-up was scheduled for (epoch ms). */
  readonly scheduled: number;
  /** When the wake-up actually fired (epoch ms). */
  readonly actual: number;
  /** `actual - scheduled`; how late the event loop delivered the timer. */
  readonly lateBy: number;
}

export interface ClockOptions {
  /**
   * Heartbeat rate for {@link Clock.onTick}, in ticks per second. Default `1`.
   * `onTick` is sugar for `every` at the `1000 / tps` ms step, so values that
   * divide 1000 evenly (1, 2, 4, 5, 8, 10, 20, 25, 50, 100 …) land on clean
   * wall-clock boundaries. Does not affect other subscriptions.
   */
  tps?: number;
  /**
   * Called once per wake-up when the timer fired noticeably later than its
   * scheduled boundary (event loop blocked, machine slept, throttled tab …).
   */
  onLatency?: (info: LatencyInfo) => void;
  /** Lateness in ms before {@link ClockOptions.onLatency} fires. Default `1500`. */
  latencyThreshold?: number;
  /**
   * Drive the timer automatically from the subscription count (default `true`):
   * the first subscription starts it, the last to leave stops it, so an idle
   * clock holds no timer and never keeps the process alive on its own. Set
   * `false` to control the timer manually via `start()` / `stop()`.
   */
  autoStart?: boolean;
}
