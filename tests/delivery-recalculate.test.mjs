import assert from "node:assert/strict";
import { test } from "node:test";
import { serviceCatalog } from "../src/features/services/catalog.ts";
import {
  deleteContract,
  saveContract,
} from "../src/features/deliveries/contractUpdate.ts";
import { isoDay, parseIsoDay } from "../src/features/deliveries/dates.ts";
import { updateDeliveries } from "../src/features/deliveries/model.ts";
import {
  recordChange,
  undoChange,
} from "../src/features/deliveries/history.ts";
import {
  deadlinePassed,
  generateDeliveries,
  newlyExpiredDeliveries,
  rescheduleDelivery,
} from "../src/features/deliveries/recalculate.ts";

const now = Date.parse("2026-11-20T00:00:00+09:00");
const contract = {
  id: "contract",
  groupId: "group",
  serviceId: "mitsuboshi",
  plans: [{ planId: "mitsuboshi-7" }],
  cycle: { unit: "week", every: 1 },
  nextDate: "2026-12-03",
};
const init = { contracts: [], deliveries: [], undo: [], events: [] };
const days = (rows) => rows.map((row) => isoDay(row.day));

test("deleting a contract retains expired deliveries and cannot be reversed by existing undo", () => {
  const first = saveContract(init, contract, 1, now);
  const second = saveContract(first, { ...contract, id: "other" }, 2, now);
  const retained = {
    ...first.deliveries[0],
    status: "done",
    skip: { skippedAt: now },
    amountOverride: 8200,
    note: "保持する",
  };
  const before = {
    ...second,
    deliveries: [retained, ...second.deliveries.slice(1)],
  };
  const deletionTime = Date.parse("2026-11-27T00:00:00+09:00");
  const failed = deleteContract(
    before,
    contract.id,
    "another-group",
    deletionTime,
  );
  assert.ok(failed.error);
  for (const field of ["contracts", "deliveries", "events", "undo"]) {
    assert.equal(failed[field], before[field]);
  }

  const deleted = deleteContract(
    before,
    contract.id,
    contract.groupId,
    deletionTime,
  );
  assert.equal(deleted.contracts[0].deletedAt, deletionTime);
  assert.deepEqual(deleted.deliveries, [
    retained,
    ...second.deliveries.slice(13),
  ]);
  assert.equal(deleted.deliveries[0], retained);
  assert.deepEqual(deleted.events.slice(0, -1), before.events);
  assert.equal(deleted.events.at(-1).type, "deleteContract");
  assert.equal(deleted.undo.length, 1);

  const undone = undoChange(deleted, 2, 3, deletionTime);
  assert.deepEqual(undone.deliveries, [retained]);
  assert.deepEqual(undone.contracts, [deleted.contracts[0]]);
  assert.ok(saveContract(deleted, contract, 3, deletionTime).error);
});

test("finds all newly expired rows in a valid Mitsuboshi reschedule preview", () => {
  const rows = generateDeliveries(contract);
  const [target] = rows;
  const preview = rescheduleDelivery(
    rows,
    contract,
    target.id,
    parseIsoDay("2026-11-12"),
    now,
  );
  assert.deepEqual(
    days(newlyExpiredDeliveries(rows, preview.deliveries, now)),
    ["2026-11-12", "2026-11-19", "2026-11-26"],
  );
  assert.equal(isoDay(rows[0].day), "2026-12-03");
  const future = rescheduleDelivery(
    rows,
    contract,
    target.id,
    parseIsoDay("2026-12-04"),
    now,
  );
  assert.deepEqual(newlyExpiredDeliveries(rows, future.deliveries, now), []);
  assert.deepEqual(newlyExpiredDeliveries(rows, rows, now), []);
});

test("allows explicit date changes across the deadline while protecting automatic updates", () => {
  const state = saveContract(init, contract, 1, now);
  const [first, second] = state.deliveries;
  const beforeCutoff = Date.parse("2026-11-26T23:59:59+09:00");
  const afterCutoff = Date.parse("2026-11-27T00:00:00+09:00");
  assert.equal(deadlinePassed(first, beforeCutoff), false);
  assert.equal(deadlinePassed(first, afterCutoff), true);

  const action = {
    type: "reschedule",
    id: first.id,
    day: parseIsoDay("2026-12-04"),
  };
  for (const time of [beforeCutoff, afterCutoff]) {
    const result = rescheduleDelivery(
      state.deliveries,
      contract,
      first.id,
      action.day,
      time,
    );
    assert.equal(result.error, undefined);
    assert.equal(result.deliveries[0].id, first.id);
    assert.equal(result.deliveries[0].day, action.day);
    assert.equal(result.deliveries[1].day, second.day + 1);
    const recorded = recordChange(
      state,
      result.deliveries,
      "更新",
      2,
      2,
      action,
      time,
    );
    assert.equal(recorded.events.at(-1).deliveryId, first.id);
    assert.equal(undoChange(recorded, 2, 3, time).deliveries, state.deliveries);
  }
  const updated = saveContract(
    state,
    { ...contract, plans: [{ planId: "mitsuboshi-14" }] },
    2,
    afterCutoff,
  );
  assert.equal(updated.deliveries[0], first);
  assert.equal(
    updated.deliveries[1].basePlanSnapshot[0].planId,
    "mitsuboshi-14",
  );
});
test("applies the Tsukulio two-person five-meal price without replacing manual totals", () => {
  const original = {
    ...contract,
    serviceId: "tsukulio",
    plans: [{ planId: "tsukulio-2x3" }],
  };
  const plans = [{ planId: "tsukulio-2x5" }];
  const changed = { ...original, plans };
  assert.equal(generateDeliveries(changed)[0].planAmount, 11990);
  const state = saveContract(init, original, 1, now);
  const manual = { ...state.deliveries[0], amountOverride: 8300 };
  const before = {
    ...state,
    deliveries: [manual, ...state.deliveries.slice(1)],
  };
  const result = saveContract(before, changed, 2, now);
  assert.equal(result.deliveries[0].planAmount, 11990);
  assert.equal(result.deliveries[0].amountOverride, 8300);
  assert.equal(state.contracts[0].plans[0].planId, "tsukulio-2x3");
});

test("DELIPICKS allows a same-week move across the year boundary only", () => {
  const deli = {
    ...contract,
    serviceId: "delipicks",
    plans: [],
    nextDate: "2026-12-31",
  };
  const rows = generateDeliveries(deli);
  const [target, following] = rows;
  const moved = rescheduleDelivery(
    rows,
    deli,
    target.id,
    parseIsoDay("2027-01-03"),
    now,
  );
  assert.equal(isoDay(moved.deliveries[0].day), "2027-01-03");
  assert.equal(moved.deliveries[0].deadline, target.deadline);
  assert.equal(moved.deliveries[1], following);
  for (const date of ["2026-12-27", "2027-01-04"]) {
    assert.match(
      rescheduleDelivery(rows, deli, target.id, parseIsoDay(date), now).error,
      /同じ週/,
    );
  }
});

test("Tsukulio allows unskipping through the cutoff and undo restores the skipped row", () => {
  const weekly = { ...contract, serviceId: "tsukulio" };
  const state = saveContract(init, weekly, 1, now);
  const [row, following] = state.deliveries;
  const original = {
    ...row,
    skip: { skippedAt: now },
    amountOverride: 8200,
    note: "memo",
  };
  assert.equal(serviceCatalog.get("tsukulio").operations.unskip, true);
  assert.equal(
    deadlinePassed(original, Date.parse("2026-11-25T23:59:59+09:00")),
    false,
  );
  assert.equal(
    deadlinePassed(original, Date.parse("2026-11-26T00:00:00+09:00")),
    true,
  );
  const before = { ...state, deliveries: [original, following] };
  const action = { id: row.id, type: "unskip" };
  const deliveries = updateDeliveries(before.deliveries, action, {}, {});
  assert.deepEqual(deliveries[0], {
    ...row,
    amountOverride: 8200,
    note: "memo",
  });
  assert.equal(deliveries[1], following);
  const updated = recordChange(before, deliveries, "解除", 2, 2, action, now);
  assert.equal(updated.events.at(-1).type, "unskip");
  assert.equal(undoChange(updated, 2, 3, now).deliveries, before.deliveries);
});

test("seeds plan prices and retains manual totals during individual and contract plan changes", () => {
  const weekly = {
    ...contract,
    serviceId: "tsukulio",
    plans: [{ planId: "tsukulio-2x3" }],
  };
  const state = saveContract(init, weekly, 1, now);
  assert.ok(state.deliveries.every((row) => row.planAmount === 7990));
  assert.ok(
    generateDeliveries(contract).every((row) => row.planAmount === 6485),
  );
  const [row, following] = state.deliveries;
  const manual = { ...row, amountOverride: 8200 };
  const action = {
    id: row.id,
    type: "changePlan",
    plans: [{ planId: "tsukulio-4x3" }],
    planAmount: 10690,
  };
  const changed = updateDeliveries(
    [manual, following],
    action,
    { ...weekly, contents: "" },
    {},
    weekly.plans,
  );
  assert.equal(changed[0].planAmount, 10690);
  assert.equal(changed[0].amountOverride, 8200);
  assert.equal(changed[1], following);
  const updated = saveContract(
    { ...state, deliveries: [manual, following] },
    { ...weekly, plans: action.plans },
    2,
    now,
  );
  assert.equal(updated.deliveries[0].planAmount, 10690);
  assert.equal(updated.deliveries[0].amountOverride, 8200);
});

test("applies a fixed-week weekday change from the first eligible delivery", () => {
  const weekly = {
    ...contract,
    serviceId: "tsukulio",
    plans: [{ planId: "tsukulio-2x3" }],
    weekday: "木",
  };
  const first = saveContract(init, weekly, 1, now);
  const afterFirstDeadline = Date.parse("2026-11-26T00:00:00+09:00");
  const updated = saveContract(
    first,
    { ...weekly, weekday: "土" },
    2,
    afterFirstDeadline,
  );
  assert.equal(updated.deliveries[0], first.deliveries[0]);
  assert.deepEqual(days(updated.deliveries).slice(0, 3), [
    "2026-12-03",
    "2026-12-12",
    "2026-12-19",
  ]);
  assert.equal(undoChange(updated, 2, 3, now).contracts, first.contracts);
});

test("creates stable IDs and deadlines for the 90 day horizon and allows same dates across contracts", () => {
  const first = saveContract(init, contract, 1, now);
  const second = saveContract(first, { ...contract, id: "another" }, 2, now);
  assert.equal(first.deliveries.length, 13);
  assert.equal(first.deliveries[0].day, parseIsoDay("2026-12-03"));
  assert.equal(first.deliveries[0].deadline, parseIsoDay("2026-11-26"));
  assert.equal(first.deliveries[0].deadlineTime, null);
  assert.equal(first.deliveries.at(-1).day, parseIsoDay("2027-02-25"));
  assert.deepEqual(first.deliveries[0].basePlanSnapshot, contract.plans);
  assert.equal(new Set(second.deliveries.map(({ id }) => id)).size, 26);
  assert.equal(second.deliveries[13].day, first.deliveries[0].day);
  assert.equal(undoChange(second, 2, 3, now).contracts, first.contracts);
});

test("uses a common DELIPICKS cutoff and preserves it during same-week changes", () => {
  const deli = {
    ...contract,
    serviceId: "delipicks",
    plans: [],
    nextDate: "2026-12-10",
  };
  const rows = generateDeliveries(deli);
  const row = rows[0];
  assert.equal(isoDay(row.deadline), "2026-12-06");
  assert.equal(
    deadlinePassed(row, Date.parse("2026-12-06T23:59:59+09:00")),
    false,
  );
  assert.equal(
    deadlinePassed(row, Date.parse("2026-12-07T00:00:00+09:00")),
    true,
  );
  const result = rescheduleDelivery(
    rows,
    deli,
    row.id,
    parseIsoDay("2026-12-13"),
    now,
  );
  assert.equal(result.deliveries[0].deadline, row.deadline);
  assert.equal(result.deliveries[1], rows[1]);
  assert.match(
    rescheduleDelivery(rows, deli, row.id, parseIsoDay("2026-12-14"), now)
      .error,
    /同じ週/,
  );
});

test("rebases multiple delivery IDs in place and undoes all changes together", () => {
  const first = saveContract(init, contract, 1, now);
  const rows = first.deliveries.map((row) => ({
    ...row,
    note: "memo",
    amountOverride: 1200,
  }));
  const before = { ...first, deliveries: rows };
  const day = parseIsoDay("2026-12-05");
  const action = { type: "reschedule", id: rows[0].id, day };
  const { deliveries } = rescheduleDelivery(
    rows,
    contract,
    action.id,
    day,
    now,
  );
  assert.deepEqual(days(deliveries).slice(0, 3), [
    "2026-12-05",
    "2026-12-12",
    "2026-12-19",
  ]);
  assert.equal(isoDay(deliveries[2].deadline), "2026-12-12");
  assert.deepEqual(
    deliveries.map(({ id }) => id),
    rows.map(({ id }) => id),
  );
  assert.ok(
    deliveries.every(
      (row) =>
        row.note === "memo" &&
        row.amountOverride === 1200 &&
        row.status === "pending",
    ),
  );
  const state = recordChange(before, deliveries, "更新", 2, 2, action, now);
  assert.equal(state.events.at(-1).affected.length, rows.length);
  const undone = undoChange(state, 2, 3, now);
  assert.equal(undone.deliveries, before.deliveries);
  assert.equal(undone.events.at(-1).deliveryId, action.id);
});

test("preserves the next date on cycle changes and rejects duplicate or reversed protected dates atomically", () => {
  const first = saveContract(init, contract, 1, now);
  const changed = { ...contract, cycle: { unit: "week", every: 2 } };
  const updated = saveContract(first, changed, 2, now);
  assert.deepEqual(days(updated.deliveries).slice(0, 3), [
    "2026-12-03",
    "2026-12-17",
    "2026-12-31",
  ]);
  for (const index of [2, 3]) {
    const deliveries = first.deliveries.map((row, i) =>
      index === i ? { ...row, status: "done" } : row,
    );
    const before = { ...first, deliveries };
    const result = saveContract(before, changed, 2, now);
    assert.match(result.error, index === 2 ? /重複/ : /逆転/);
    for (const field of ["deliveries", "contracts", "events", "undo"])
      assert.equal(result[field], before[field]);
  }
  assert.equal(serviceCatalog.get("mitsuboshi").operations.planChange, false);
  assert.equal(serviceCatalog.get("mitsuboshi").operations.skip, false);
});
