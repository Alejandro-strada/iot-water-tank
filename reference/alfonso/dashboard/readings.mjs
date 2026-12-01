// Presentation checks do not replace sensor validation or Firebase rules.
export const CAPACITY_LITERS = 2;
export const STALE_AFTER_MS = 60_000;
const MIN_TIMESTAMP_MS = 1_704_067_200_000;
const MAX_TIMESTAMP_MS = 8_640_000_000_000_000; // JavaScript Date limit.
const FUTURE_TOLERANCE_MS = 10_000;

function inRange(value, minimum, maximum) {
  return Number.isFinite(value) && value >= minimum && value <= maximum;
}

export function isValidReading(value) {
  return value !== null && typeof value === "object" &&
    inRange(value.distanceCm, 2, 400) &&
    inRange(value.liters, 0, CAPACITY_LITERS) &&
    inRange(value.fillPercent, 0, 100) &&
    inRange(value.levelPercent, 0, 100) &&
    typeof value.endpointClamped === "boolean" &&
    Number.isSafeInteger(value.measuredAt) &&
    inRange(value.measuredAt, MIN_TIMESTAMP_MS, MAX_TIMESTAMP_MS) &&
    Number.isSafeInteger(value.receivedAt) &&
    inRange(value.receivedAt, MIN_TIMESTAMP_MS, MAX_TIMESTAMP_MS);
}

export function readingFreshness(reading, now) {
  if (!isValidReading(reading)) return "missing";
  if (reading.measuredAt > now + FUTURE_TOLERANCE_MS ||
      reading.receivedAt > now + FUTURE_TOLERANCE_MS) return "clock-error";
  if (now - reading.measuredAt > STALE_AFTER_MS ||
      now - reading.receivedAt > STALE_AFTER_MS) return "stale";
  return "fresh";
}
