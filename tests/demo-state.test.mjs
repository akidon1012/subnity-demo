import assert from "node:assert/strict";
import { test } from "node:test";
import { saveContract } from "../src/features/deliveries/contractUpdate.ts";
import { isoDay, parseIsoDay } from "../src/features/deliveries/dates.ts";
import { createDemoDeliveryState } from "../src/features/deliveries/demoState.ts";
import { serviceCatalog } from "../src/features/services/catalog.ts";
import { deadlinePassed } from "../src/features/deliveries/recalculate.ts";

test("public demo has coherent states and deadline examples on every weekday", () => {
  const start = parseIsoDay("2026-12-28");
  for (let day = start; day < start + 7; day++) {
    const now = Date.parse(`${isoDay(day)}T12:00:00+09:00`);
    const state = createDemoDeliveryState(day, now);
    assert.deepEqual(
      state.contracts.map(({ serviceId }) => serviceId),
      ["tsukulio", "mitsuboshi", "delipicks"],
    );
    const pending = state.deliveries.filter((row) => row.status === "pending");
    assert.ok(pending.some((row) => deadlinePassed(row, now)));
    assert.ok(pending.some((row) => row.deadline - day === 2));
    assert.ok(pending.some((row) => row.deadline - day > 3));
    assert.ok(
      state.deliveries.some((row) => row.status === "done" && !row.skip),
    );
    const skipped = state.deliveries.filter((row) => row.skip);
    assert.equal(skipped.length, 1);
    assert.equal(skipped[0].status, "done");
    const contract = state.contracts.find(
      ({ id }) => id === skipped[0].subscriptionId,
    );
    assert.ok(serviceCatalog.get(contract.serviceId).operations.unskip);
    assert.ok(state.deliveries.every((row) => row.day >= day));
    assert.equal(
      new Set(state.deliveries.map(({ id }) => id)).size,
      state.deliveries.length,
    );
    assert.deepEqual(state.events, []);
    assert.deepEqual(state.undo, []);
  }
});

test("Sunday-to-Thursday edits move only eligible Tsukulio sample deliveries", () => {
  const now = Date.parse("2026-12-03T12:00:00+09:00");
  const state = createDemoDeliveryState(parseIsoDay("2026-12-03"), now);
  const contract = state.contracts.find(
    ({ serviceId }) => serviceId === "tsukulio",
  );
  const [expired, expiredAgain, completed, skipped, eligible, following] =
    state.deliveries.filter(
      ({ subscriptionId }) => subscriptionId === contract.id,
    );
  const completedRow = { ...completed, status: "done" };
  const skippedRow = {
    ...skipped,
    status: "done",
    skip: { skippedAt: now },
    skipCount: 1,
  };
  const customRow = {
    ...eligible,
    contents: "個別の配送内容",
    planOverride: [{ planId: "tsukulio-2x5" }],
    planAmount: 11990,
    amountOverride: 12345,
    note: "個別メモ",
  };
  const before = {
    ...state,
    deliveries: state.deliveries.map((row) => {
      if (row === completed) return completedRow;
      if (row === skipped) return skippedRow;
      if (row === eligible) return customRow;
      return row;
    }),
  };
  const result = saveContract(before, { ...contract, weekday: "木" }, 1, now);
  assert.equal(result.error, undefined);
  const rowById = (id) => result.deliveries.find((row) => row.id === id);
  const dates = (row) => [isoDay(row.day), isoDay(row.deadline)];
  assert.deepEqual(
    [expired, expiredAgain, completedRow, skippedRow].map(dates),
    [
      ["2026-12-06", "2026-11-25"],
      ["2026-12-13", "2026-12-02"],
      ["2026-12-20", "2026-12-09"],
      ["2026-12-27", "2026-12-16"],
    ],
  );
  for (const row of [expired, expiredAgain, completedRow, skippedRow]) {
    assert.equal(rowById(row.id), row);
  }
  assert.deepEqual(dates(customRow), ["2027-01-03", "2026-12-23"]);
  assert.deepEqual(dates(rowById(customRow.id)), ["2026-12-31", "2026-12-23"]);
  assert.deepEqual(dates(following), ["2027-01-10", "2026-12-30"]);
  assert.deepEqual(dates(rowById(following.id)), ["2027-01-07", "2026-12-30"]);
  assert.deepEqual(rowById(customRow.id), {
    ...customRow,
    day: parseIsoDay("2026-12-31"),
  });
});
