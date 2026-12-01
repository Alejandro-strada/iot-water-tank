import test from "node:test";
import assert from "node:assert/strict";
import { isValidReading, readingFreshness } from "../dashboard/readings.mjs";

const now = Date.UTC(2026, 10, 25, 12);
const sample = {
  distanceCm: 11.54,
  liters: 1,
  fillPercent: 50,
  levelPercent: 51.3,
  endpointClamped: false,
  measuredAt: now - 1000,
  receivedAt: now,
};

test("accepts a current sample and a genuine empty measurement", () => {
  assert.equal(isValidReading(sample), true);
  assert.equal(readingFreshness(sample, now), "fresh");
  assert.equal(isValidReading({ ...sample, liters: 0, fillPercent: 0 }), true);
  assert.equal(isValidReading({ ...sample, endpointClamped: true }), true);
});

test("rejects missing or malformed fields instead of converting them to zero", () => {
  for (const value of [null, undefined, {}, [], "0"]) {
    assert.equal(isValidReading(value), false);
    assert.equal(readingFreshness(value, now), "missing");
  }
  for (const field of Object.keys(sample)) {
    const incomplete = { ...sample };
    delete incomplete[field];
    assert.equal(isValidReading(incomplete), false, field);
  }
  for (const invalid of [
    { liters: NaN }, { liters: Infinity }, { liters: -0.01 }, { liters: 2.01 },
    { liters: "1" }, { fillPercent: 101 }, { levelPercent: -1 },
    { distanceCm: 1.9 }, { measuredAt: 0 }, { receivedAt: "today" },
    { measuredAt: Number.MAX_SAFE_INTEGER },
    { endpointClamped: "false" },
  ]) assert.equal(isValidReading({ ...sample, ...invalid }), false);
});

test("becomes stale after 60 seconds even with no new snapshot", () => {
  const reading = { ...sample, measuredAt: now, receivedAt: now };
  assert.equal(readingFreshness(reading, now + 60_000), "fresh");
  assert.equal(readingFreshness(reading, now + 60_001), "stale");
  assert.equal(readingFreshness({ ...reading, measuredAt: now - 61_000 }, now), "stale");
  assert.equal(readingFreshness({ ...reading, receivedAt: now - 61_000 }, now), "stale");
});

test("flags future timestamps while tolerating a small clock difference", () => {
  assert.equal(readingFreshness({ ...sample, measuredAt: now + 10_000 }, now), "fresh");
  assert.equal(readingFreshness({ ...sample, measuredAt: now + 10_001 }, now), "clock-error");
  assert.equal(readingFreshness({ ...sample, receivedAt: now + 10_001 }, now), "clock-error");
});
