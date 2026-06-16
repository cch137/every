import { test } from "node:test";
import assert from "node:assert/strict";
import { toMs } from "../src/duration.js";

test("number is taken as milliseconds (floored)", () => {
  assert.equal(toMs(1500), 1500);
  assert.equal(toMs(1500.9), 1500);
});

test("single-unit strings", () => {
  assert.equal(toMs("500ms"), 500);
  assert.equal(toMs("30s"), 30_000);
  assert.equal(toMs("5m"), 300_000);
  assert.equal(toMs("2h"), 7_200_000);
  assert.equal(toMs("1d"), 86_400_000);
});

test("contiguous compound strings, trimmed and case-insensitive", () => {
  assert.equal(toMs("1h30m"), 5_400_000);
  assert.equal(toMs(" 1H30M "), 5_400_000);
});

test("object form", () => {
  assert.equal(toMs({ minutes: 5 }), 300_000);
  assert.equal(toMs({ hours: 1, minutes: 30 }), 5_400_000);
  assert.equal(toMs({ days: 1 }), 86_400_000);
});

test("rejects non-positive and unparseable input", () => {
  assert.throws(() => toMs(0));
  assert.throws(() => toMs(-5));
  assert.throws(() => toMs({}));
  assert.throws(() => toMs(""));
  assert.throws(() => toMs("abc"));
  assert.throws(() => toMs("5x"));
  assert.throws(() => toMs("1h 30m")); // spaces between tokens not allowed
});
