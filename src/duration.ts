export interface DurationObject {
  days?: number;
  hours?: number;
  minutes?: number;
  seconds?: number;
  ms?: number;
}

/**
 * An interval as:
 * - a number of milliseconds, or
 * - a duration string of contiguous `<number><unit>` tokens — `ms`, `s`, `m`,
 *   `h`, `d` — e.g. `"500ms"`, `"30s"`, `"5m"`, `"2h"`, `"1d"`, `"1h30m"`
 *   (no spaces between tokens), or
 * - a {@link DurationObject}.
 */
export type DurationInput = number | string | DurationObject;

const UNIT_MS = {
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
} as const;

type Unit = keyof typeof UNIT_MS;

const TOKEN = /(\d+(?:\.\d+)?)(ms|s|m|h|d)/g;

function parseDurationString(input: string): number {
  const str = input.trim().toLowerCase();
  let total = 0;
  let consumed = 0;
  TOKEN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN.exec(str)) !== null) {
    // Reject gaps between tokens (stray characters, spaces, garbage).
    if (match.index !== consumed) break;
    total += parseFloat(match[1]!) * UNIT_MS[match[2] as Unit];
    consumed = TOKEN.lastIndex;
  }
  if (consumed === 0 || consumed !== str.length) {
    throw new RangeError(
      `every: cannot parse duration "${input}" — use e.g. "500ms", "30s", "5m", "2h", "1d", "1h30m"`,
    );
  }
  return total;
}

/** Resolve any {@link DurationInput} to a positive integer number of milliseconds. */
export function toMs(input: DurationInput): number {
  let ms: number;
  if (typeof input === "number") {
    ms = input;
  } else if (typeof input === "string") {
    ms = parseDurationString(input);
  } else {
    ms = (input.days ?? 0) * UNIT_MS.d +
      (input.hours ?? 0) * UNIT_MS.h +
      (input.minutes ?? 0) * UNIT_MS.m +
      (input.seconds ?? 0) * UNIT_MS.s +
      (input.ms ?? 0);
  }
  if (!Number.isFinite(ms) || ms <= 0) {
    throw new RangeError(
      `every: interval must resolve to a positive duration, got ${JSON.stringify(input)}`,
    );
  }
  return Math.floor(ms);
}
