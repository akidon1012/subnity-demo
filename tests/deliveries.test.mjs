import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createDemoDeliveries,
  services,
  subscriptions,
} from "../src/features/deliveries/demo.ts";
import {
  recordChange,
  undoChange,
} from "../src/features/deliveries/history.ts";
import {
  isWithinChangeDeadline,
  updateDeliveries,
} from "../src/features/deliveries/model.ts";

const service = { cycleDays: 7, deadlineDays: 4 };
const subscription = { intervalDays: 14 };
const order = {
  id: "order",
  subscriptionId: "subscription",
  day: 30,
  deadline: 25,
  contents: "個別の配送内容",
  status: "done",
  skipCount: 0,
};
const following = {
  ...order,
  id: "following",
  day: 60,
  contents: "次の配送内容",
};
const skip = { type: "skip", id: order.id, skippedAt: 1700000000000 };
const unskip = { type: "unskip", id: order.id };
const initial = { deliveries: [order, following], events: [], undo: [] };

test("a plan change applies the catalog price to one pending order and can be undone", () => {
  const demo = createDemoDeliveries(10);
  const delivery = demo.find(
    (item) => item.subscriptionId === "due-today-meals",
  );
  const contract = subscriptions.find(
    (item) => item.id === delivery.subscriptionId,
  );
  const catalog = services.find((item) => item.id === contract.serviceId);
  const next = {
    ...createDemoDeliveries(50).find((item) => item.id === delivery.id),
    id: "later",
  };
  const previous = {
    ...delivery,
    plan: { ...delivery.plan, priceOverride: 3000 },
  };
  const before = { deliveries: [previous, next], events: [], undo: [] };
  const action = { type: "changePlan", id: delivery.id, planId: "demo-6" };
  const updated = updateDeliveries(
    before.deliveries,
    action,
    contract,
    catalog,
  );
  assert.equal(updated[0].status, "pending");
  assert.equal(updated[0].contents, "6食セット");
  assert.deepEqual(updated[0].plan, {
    id: "demo-6",
    name: "6食セット",
    source: "override",
    price: 4500,
  });
  assert.equal(updated[1], next);
  assert.equal(contract.defaultPlanId, "demo-4");
  assert.equal(next.plan.source, "default");
  assert.equal(updateDeliveries(updated, action, contract, catalog), updated);
  assert.equal(
    updateDeliveries(
      updated,
      { ...action, planId: "unregistered" },
      contract,
      catalog,
    ),
    updated,
  );
  const state = recordChange(before, updated, "plan", 1, 10, action, 100);
  assert.deepEqual(undoChange(state, 1, 11, 101).deliveries, before.deliveries);
  const reset = updateDeliveries(
    updated,
    { ...action, planId: contract.defaultPlanId },
    contract,
    catalog,
  );
  assert.deepEqual(reset[0], delivery);

  const edited = updateDeliveries(
    updated,
    { type: "reschedule", id: delivery.id, day: 15 },
    contract,
    catalog,
  );
  assert.equal(updateDeliveries(edited, action, contract, catalog), edited);
  const skipped = updateDeliveries(
    edited,
    { type: "skip", id: delivery.id, skippedAt: 100 },
    contract,
    catalog,
  );
  const restored = updateDeliveries(
    skipped,
    { type: "unskip", id: delivery.id },
    contract,
    catalog,
  );
  for (const [current, untouched] of [edited, skipped, restored]) {
    assert.equal(current.plan, updated[0].plan);
    assert.equal(current.contents, updated[0].contents);
    assert.equal(untouched, next);
  }
  assert.equal(restored[0].day, 15);
});

function change(state, action, now) {
  const deliveries = updateDeliveries(
    state.deliveries,
    action,
    subscription,
    service,
  );
  return recordChange(
    state,
    deliveries,
    action.type,
    now,
    now,
    action,
    skip.skippedAt + now,
  );
}

test("skip completes the delivery, retains dates, and records the state change", () => {
  const state = change(initial, skip, 1);
  const [updated, next] = state.deliveries;
  assert.deepEqual(updated, {
    ...order,
    status: "done",
    skipCount: 1,
    skip: {
      skippedAt: skip.skippedAt,
    },
  });
  assert.equal(state.deliveries.length, 2);
  assert.equal(next, following);
  assert.deepEqual(
    state.events.map(({ type, before, after }) => [type, before, after]),
    [["skip", order, updated]],
  );
  assert.equal(change(state, skip, 2), state);
});

test("formal unskip keeps the dates and allows consecutive skip cycles", () => {
  const skipped = change(initial, skip, 1);
  const restored = change(skipped, unskip, 2);
  assert.deepEqual(restored.deliveries, [
    { ...order, status: "pending", skipCount: 1 },
    following,
  ]);
  assert.deepEqual(
    restored.events.map((event) => event.type),
    ["skip", "unskip"],
  );
  assert.equal(change(restored, unskip, 3), restored);
  const skippedAgain = change(
    restored,
    { ...skip, skippedAt: skip.skippedAt + 1 },
    3,
  );
  assert.deepEqual(skippedAgain.deliveries[0], {
    ...skipped.deliveries[0],
    skipCount: 2,
    skip: {
      skippedAt: skip.skippedAt + 1,
    },
  });
  const restoredAgain = change(skippedAgain, unskip, 4);
  assert.deepEqual(restoredAgain.deliveries, [
    { ...order, status: "pending", skipCount: 2 },
    following,
  ]);
  assert.deepEqual(
    restoredAgain.events.map(({ type }) => type),
    ["skip", "unskip", "skip", "unskip"],
  );
  const moved = change(
    restoredAgain,
    { type: "reschedule", id: order.id, day: 35 },
    5,
  );
  const skippedAfterMove = change(moved, skip, 6);
  const restoredAfterMove = change(skippedAfterMove, unskip, 7);
  assert.deepEqual(restoredAfterMove.deliveries[0], {
    ...order,
    day: 35,
    deadline: 31,
    status: "pending",
    skipCount: 3,
  });
});

test("rejects reopening or rescheduling a skipped order without changing data or history", () => {
  const pending = {
    ...order,
    status: "pending",
    planOverride: [{ planId: "custom" }],
    amountOverride: 12345,
    note: "個別メモ",
  };
  const before = {
    ...initial,
    deliveries: [
      pending,
      following,
      { ...following, id: "other", subscriptionId: "other-contract" },
    ],
  };
  const skipped = change(before, skip, 1);
  for (const action of [
    { type: "reopen", id: order.id },
    { type: "reschedule", id: order.id, day: 40 },
  ]) {
    assert.equal(
      updateDeliveries(skipped.deliveries, action, subscription, service),
      skipped.deliveries,
    );
    assert.equal(change(skipped, action, 2), skipped);
  }

  const restored = change(skipped, unskip, 2);
  assert.deepEqual(restored.deliveries[0], { ...pending, skipCount: 1 });
  assert.equal(restored.deliveries[1], before.deliveries[1]);
  assert.equal(restored.deliveries[2], before.deliveries[2]);
  assert.deepEqual(
    restored.events.map(({ type }) => type),
    ["skip", "unskip"],
  );
  assert.equal(undoChange(restored, 2, 3, 30).deliveries, skipped.deliveries);
  assert.equal(undoChange(skipped, 1, 3, 30).deliveries, before.deliveries);
});

test("only pending orders qualify through the end of their deadline day", () => {
  const pending = { ...order, status: "pending" };
  assert.equal(isWithinChangeDeadline(order, 24), false);
  assert.equal(isWithinChangeDeadline(pending, 24), true);
  assert.equal(isWithinChangeDeadline(pending, 25), true);
  assert.equal(isWithinChangeDeadline(pending, 26), false);
});

test("consecutive undos restore exact snapshots and append identifiable undo events", () => {
  const skipped = change(initial, skip, 1);
  const restored = change(skipped, unskip, 2);
  assert.equal(undoChange(restored, 1, 3, 30), restored);
  const undoUnskip = undoChange(restored, 2, 3, 30);
  assert.deepEqual(undoUnskip.deliveries, skipped.deliveries);
  const undoSkip = undoChange(undoUnskip, 1, 4, 40);
  assert.deepEqual(undoSkip.deliveries, initial.deliveries);
  assert.deepEqual(undoSkip.undo, []);
  assert.deepEqual(
    undoSkip.events.map(({ type, undoesEventId }) => [type, undoesEventId]),
    [
      ["skip", undefined],
      ["unskip", undefined],
      ["undo", 2],
      ["undo", 1],
    ],
  );
  const retry = change(undoSkip, skip, 5);
  assert.deepEqual(retry.deliveries, skipped.deliveries);
  assert.equal(new Set(retry.events.map(({ id }) => id)).size, 5);
  assert.equal(undoChange(retry, 5, 8005, 50), retry);
});

test("successful operations and undo preserve unacknowledged errors", () => {
  const error = "配送予定を更新できませんでした。";
  const changed = change({ ...initial, error }, skip, 1);
  assert.equal(changed.error, error);
  assert.equal(undoChange(changed, 1, 2, 20).error, error);
});

test("rescheduling, completion and reopening still update only the intended fields", () => {
  const reopened = change(initial, { type: "reopen", id: order.id }, 1);
  assert.deepEqual(reopened.deliveries[0], { ...order, status: "pending" });
  const completed = change(reopened, { type: "complete", id: order.id }, 2);
  assert.deepEqual(completed.deliveries[0], order);
  const rescheduled = change(
    completed,
    { type: "reschedule", id: order.id, day: 35 },
    3,
  );
  assert.deepEqual(rescheduled.deliveries[0], {
    ...order,
    day: 35,
    deadline: 31,
    status: "pending",
  });
  assert.deepEqual(
    undoChange(rescheduled, 3, 4, 40).deliveries,
    completed.deliveries,
  );
});

test("rescheduling a pending delivery keeps it actionable until explicitly completed", () => {
  const pending = { ...order, status: "pending" };
  const before = { ...initial, deliveries: [pending, following] };
  const moved = change(
    before,
    { type: "reschedule", id: order.id, day: 40 },
    1,
  );
  assert.deepEqual(moved.deliveries, [
    { ...pending, day: 40, deadline: 36 },
    following,
  ]);
  assert.equal(isWithinChangeDeadline(moved.deliveries[0], 36), true);
  assert.equal(
    change(moved, { type: "complete", id: order.id }, 2).deliveries[0].status,
    "done",
  );
  assert.deepEqual(undoChange(moved, 1, 2, 20).deliveries, before.deliveries);
});
