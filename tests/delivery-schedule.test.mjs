import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { calculateDeliveryDates } from "../src/features/deliveries/schedule.ts";

const weekly = (every) => ({ unit: "week", every });

for (const [weeks, expected] of [
  [
    1,
    [
      "2026-12-03",
      "2026-12-10",
      "2026-12-17",
      "2026-12-24",
      "2026-12-31",
      "2027-01-07",
    ],
  ],
  [2, ["2026-12-03", "2026-12-17", "2026-12-31"]],
  [3, ["2026-12-03", "2026-12-24"]],
  [4, ["2026-12-03", "2026-12-31"]],
]) {
  test(`calculates every ${weeks} week(s) across a month and year boundary`, () => {
    assert.deepEqual(
      calculateDeliveryDates("2026-12-03", weekly(weeks), "2027-01-07"),
      expected,
    );
  });
}

test("includes a delivery on either boundary, and excludes the next date beyond it", () => {
  assert.deepEqual(
    calculateDeliveryDates("2026-12-03", weekly(1), "2026-12-10"),
    ["2026-12-03", "2026-12-10"],
  );
  assert.deepEqual(
    calculateDeliveryDates("2026-12-03", weekly(1), "2026-12-09"),
    ["2026-12-03"],
  );
  assert.deepEqual(
    calculateDeliveryDates("2026-12-03", weekly(1), "2026-12-03"),
    ["2026-12-03"],
  );
  assert.deepEqual(
    calculateDeliveryDates("2026-12-03", weekly(1), "2026-12-02"),
    [],
  );
});

test("handles both leap day and the end of February in a common year", () => {
  assert.deepEqual(
    calculateDeliveryDates("2024-02-22", weekly(1), "2024-03-07"),
    ["2024-02-22", "2024-02-29", "2024-03-07"],
  );
  assert.deepEqual(
    calculateDeliveryDates("2023-02-21", weekly(1), "2023-03-07"),
    ["2023-02-21", "2023-02-28", "2023-03-07"],
  );
});

test("rejects nonpositive, fractional, nonfinite and unsafe intervals and unsupported units", () => {
  for (const every of [
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.throws(
      () => calculateDeliveryDates("2026-12-03", weekly(every), "2027-01-07"),
      RangeError,
    );
  }
  for (const unit of ["day", "month"]) {
    assert.throws(
      () =>
        calculateDeliveryDates("2026-12-03", { unit, every: 1 }, "2027-01-07"),
      RangeError,
    );
  }
});

test("rejects invalid calendar dates and datetime strings at either boundary", () => {
  for (const invalid of [
    "",
    "2026-2-03",
    "2026-02-29",
    "2026-04-31",
    "2026-13-01",
    "2026-12-03T00:00:00Z",
  ]) {
    assert.throws(
      () => calculateDeliveryDates(invalid, weekly(1), "2027-01-07"),
      RangeError,
    );
    assert.throws(
      () => calculateDeliveryDates("2026-12-03", weekly(1), invalid),
      RangeError,
    );
  }
});

test("matches across process time zones through a daylight-saving transition", () => {
  const moduleUrl = new URL(
    "../src/features/deliveries/schedule.ts",
    import.meta.url,
  );
  const script = `
    import { calculateDeliveryDates } from ${JSON.stringify(moduleUrl.href)};
    console.log(JSON.stringify(calculateDeliveryDates("2026-03-01", { unit: "week", every: 1 }, "2026-03-16")));
  `;
  for (const TZ of ["UTC", "America/Los_Angeles", "Asia/Tokyo"]) {
    const output = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      { env: { ...process.env, TZ }, encoding: "utf8" },
    );
    assert.deepEqual(JSON.parse(output), [
      "2026-03-01",
      "2026-03-08",
      "2026-03-15",
    ]);
  }
});

test("is repeatable and leaves the frozen arguments unchanged", () => {
  const args = Object.freeze([
    "2026-12-03",
    Object.freeze(weekly(2)),
    "2027-03-03",
  ]);
  const first = calculateDeliveryDates(...args);
  assert.deepEqual(first, [
    "2026-12-03",
    "2026-12-17",
    "2026-12-31",
    "2027-01-14",
    "2027-01-28",
    "2027-02-11",
    "2027-02-25",
  ]);
  assert.deepEqual(calculateDeliveryDates(...args), first);
  assert.deepEqual(args, ["2026-12-03", weekly(2), "2027-03-03"]);
});
