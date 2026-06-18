import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createClock } from "../src/clock.js";
import type { Tick } from "../src/types.js";

const withTimers = (fn: () => void) => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  try {
    fn();
  } finally {
    mock.timers.reset();
  }
};

test("fires on wall-clock boundaries with incrementing seq and delta", () => {
  withTimers(() => {
    const clock = createClock();
    const ticks: Tick[] = [];
    clock.everySecond((tick) => { ticks.push(tick); });

    mock.timers.tick(999);
    assert.equal(ticks.length, 0, "no fire before the boundary");

    mock.timers.tick(1); // t = 1000
    mock.timers.tick(1000); // t = 2000
    assert.equal(ticks.length, 2);
    assert.deepEqual(ticks.map((t) => t.seq), [1, 2]);
    assert.deepEqual(ticks.map((t) => t.t), [1000, 2000]);
    assert.deepEqual(ticks.map((t) => t.delta), [1000, 1000]);
  });
});

test("unsubscribe stops further fires", () => {
  withTimers(() => {
    const clock = createClock();
    let count = 0;
    const stop = clock.everySecond(() => { count++; });

    mock.timers.tick(1000);
    mock.timers.tick(1000);
    assert.equal(count, 2);

    stop();
    assert.equal(clock.size, 0);
    mock.timers.tick(5000);
    assert.equal(count, 2, "no fire after unsubscribe");
  });
});

test("autoStart:false holds until start()", () => {
  withTimers(() => {
    const clock = createClock({ autoStart: false });
    let count = 0;
    clock.everySecond(() => { count++; });

    mock.timers.tick(3000);
    assert.equal(count, 0, "nothing fires before start()");

    clock.start();
    mock.timers.tick(1000);
    assert.ok(count >= 1, "fires after start()");
  });
});

test("stop() halts and start() resumes", () => {
  withTimers(() => {
    const clock = createClock();
    let count = 0;
    clock.everySecond(() => { count++; });

    mock.timers.tick(1000);
    assert.equal(count, 1);

    clock.stop();
    mock.timers.tick(5000);
    assert.equal(count, 1, "no fire while stopped");

    clock.start();
    mock.timers.tick(1000);
    assert.ok(count >= 2, "resumes after start()");
  });
});

test("onError isolates a throwing handler", () => {
  withTimers(() => {
    const clock = createClock();
    const errors: unknown[] = [];
    clock.everySecond(
      () => {
        throw new Error("boom");
      },
      { onError: (e) => errors.push(e) },
    );

    assert.doesNotThrow(() => mock.timers.tick(1000));
    assert.equal(errors.length, 1);
  });
});

test("everyMinute aligns to the 60s boundary", () => {
  withTimers(() => {
    const clock = createClock();
    let count = 0;
    clock.everyMinute(() => { count++; });

    mock.timers.tick(59_000);
    assert.equal(count, 0);
    mock.timers.tick(1_000); // t = 60_000
    assert.equal(count, 1);
  });
});

test("onTick fires every second by default with the shared Tick payload", () => {
  withTimers(() => {
    const clock = createClock();
    const ticks: Tick[] = [];
    clock.onTick((tick) => { ticks.push(tick); });

    mock.timers.tick(999);
    assert.equal(ticks.length, 0, "no fire before the first boundary");

    mock.timers.tick(1); // t = 1000
    mock.timers.tick(1000); // t = 2000
    assert.deepEqual(ticks.map((t) => t.t), [1000, 2000]);
    assert.deepEqual(ticks.map((t) => t.seq), [1, 2]);
  });
});

test("tps sets the heartbeat step: onTick every tick, everySecond every N ticks", () => {
  withTimers(() => {
    const clock = createClock({ tps: 10 }); // 100ms tick
    let ticks = 0;
    let secs = 0;
    clock.onTick(() => { ticks++; });
    clock.everySecond(() => { secs++; });

    for (let i = 0; i < 10; i++) mock.timers.tick(100);
    assert.equal(ticks, 10);
    assert.equal(secs, 1);
  });
});

test("onTick supports the same options (preventOverlap)", () => {
  withTimers(() => {
    const clock = createClock();
    let starts = 0;
    const pending = new Promise<void>(() => {}); // never settles
    clock.onTick(() => { starts++; return pending; }, { preventOverlap: true });

    mock.timers.tick(1000); // starts run 1
    mock.timers.tick(1000); // skipped — run 1 still pending
    mock.timers.tick(1000); // skipped
    assert.equal(starts, 1);
  });
});

test("invalid tps throws", () => {
  assert.throws(() => createClock({ tps: 0 }), RangeError);
  assert.throws(() => createClock({ tps: -1 }), RangeError);
});

test("interval strings resolve through every()", () => {
  withTimers(() => {
    const clock = createClock();
    let count = 0;
    clock.every("2s", () => { count++; });

    mock.timers.tick(1999);
    assert.equal(count, 0);
    mock.timers.tick(1); // t = 2000
    assert.equal(count, 1);
    mock.timers.tick(2000); // t = 4000
    assert.equal(count, 2);
  });
});
