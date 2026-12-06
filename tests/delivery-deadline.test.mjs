import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { calculateDeliveryDeadline } from "../src/features/deliveries/deadline.ts";

const timezone = "Asia/Tokyo";
const tsukulio = Object.freeze({
  kind: "week_relative",
  weekStart: 1,
  weekOffset: -1,
  deadlineWeekday: 3,
  deadlineTime: "23:59",
  timezone,
});
const delipicks = { ...tsukulio, deadlineWeekday: 1, deadlineTime: "00:00" };
const mitsuboshi = { kind: "days_before_delivery", daysBefore: 7, timezone };

test("calculates normal deadlines for all three prototype rules", () => {
  for (const [rule, date, time] of [
    [tsukulio, "2026-12-02", "23:59"],
    [delipicks, "2026-11-30", "00:00"],
    [mitsuboshi, "2026-12-03", null],
  ]) {
    assert.deepEqual(calculateDeliveryDeadline("2026-12-10", rule), {
      date,
      time,
      timezone,
    });
  }
});

test("uses the configured week boundary for different delivery weekdays", () => {
  assert.equal(
    calculateDeliveryDeadline("2026-12-07", tsukulio).date,
    "2026-12-02",
  );
  assert.equal(
    calculateDeliveryDeadline("2026-12-13", tsukulio).date,
    "2026-12-02",
  );
  assert.equal(
    calculateDeliveryDeadline("2026-12-13", { ...tsukulio, weekStart: 0 }).date,
    "2026-12-09",
  );
});

test("handles other relative weeks, year boundaries, and leap days", () => {
  assert.equal(
    calculateDeliveryDeadline("2027-01-04", { ...tsukulio, weekOffset: -2 })
      .date,
    "2026-12-23",
  );
  assert.equal(
    calculateDeliveryDeadline("2024-03-07", mitsuboshi).date,
    "2024-02-29",
  );
  assert.equal(
    calculateDeliveryDeadline("2023-03-07", mitsuboshi).date,
    "2023-02-28",
  );
  assert.equal(
    calculateDeliveryDeadline("2026-12-10", {
      ...mitsuboshi,
      deadlineTime: "12:30",
    }).time,
    "12:30",
  );
});

test("rejects invalid dates, rules, weekdays, offsets, times, and zones", () => {
  assert.throws(
    () => calculateDeliveryDeadline("2026-02-29", tsukulio),
    RangeError,
  );
  for (const rule of [
    { ...tsukulio, kind: "unknown" },
    { ...tsukulio, weekStart: -1 },
    { ...tsukulio, deadlineWeekday: 7 },
    { ...tsukulio, weekOffset: 0.5 },
    { ...tsukulio, weekOffset: Number.MAX_SAFE_INTEGER },
    { ...tsukulio, deadlineTime: undefined },
    { ...tsukulio, deadlineTime: "24:00" },
    { ...tsukulio, timezone: "Unknown/Zone" },
    { ...mitsuboshi, daysBefore: -1 },
    { ...mitsuboshi, daysBefore: 1.5 },
    { ...mitsuboshi, daysBefore: 4_000_000 },
    { ...mitsuboshi, deadlineTime: "8:00" },
  ]) {
    assert.throws(
      () => calculateDeliveryDeadline("2026-12-10", rule),
      RangeError,
    );
  }
});

test("keeps the same local deadline and zone regardless of the host time zone", () => {
  const moduleUrl = new URL(
    "../src/features/deliveries/deadline.ts",
    import.meta.url,
  );
  const script = `
    import { calculateDeliveryDeadline } from ${JSON.stringify(moduleUrl.href)};
    console.log(JSON.stringify(calculateDeliveryDeadline("2026-03-09", ${JSON.stringify(delipicks)})));
  `;
  for (const TZ of ["UTC", "America/Los_Angeles", "Asia/Tokyo"]) {
    const output = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        env: { ...process.env, TZ },
        encoding: "utf8",
      },
    );
    assert.deepEqual(JSON.parse(output), {
      date: "2026-03-02",
      time: "00:00",
      timezone,
    });
  }
});
