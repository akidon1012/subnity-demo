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
import { updateDeliveries } from "../src/features/deliveries/model.ts";
import { describePlans } from "../src/features/services/plans.ts";

const subscription = subscriptions.find(
  ({ serviceId }) => serviceId === "tsukulio",
);
const service = services.find(({ id }) => id === subscription.serviceId);
const base = subscription.basePlans;
const changed = [{ planId: "tsukulio-4x3" }];

test("displays the single stored plan by ID", () => {
  const options = [{ id: base[0].planId, name: "2人前×3食" }];
  assert.equal(describePlans(options, base), "2人前×3食");
  assert.equal(describePlans(options, []), undefined);
});

test("stores only the delivery override, clears it on return to base, and supports Undo", () => {
  const deliveries = createDemoDeliveries(100).map((delivery) => ({
    ...delivery,
    status: "pending",
  }));
  const current = deliveries.find(
    ({ subscriptionId }) => subscriptionId === subscription.id,
  );
  const action = { type: "changePlan", id: current.id, plans: changed };
  const after = updateDeliveries(deliveries, action, subscription, service);
  assert.deepEqual(
    after.find(({ id }) => id === current.id),
    { ...current, planOverride: changed },
  );
  for (const delivery of deliveries.filter(({ id }) => id !== current.id)) {
    assert.equal(
      after.find(({ id }) => id === delivery.id),
      delivery,
    );
  }
  assert.deepEqual(base, [{ planId: "tsukulio-2x3" }]);
  assert.equal(
    updateDeliveries(
      deliveries,
      { ...action, plans: [...base, ...changed] },
      subscription,
      service,
    ),
    deliveries,
  );
  const state = recordChange(
    { deliveries, events: [], undo: [] },
    after,
    "更新",
    1,
    100,
    action,
    100,
  );
  const reset = { ...action, plans: base };
  const returned = updateDeliveries(after, reset, subscription, service);
  assert.deepEqual(
    returned.find(({ id }) => id === current.id),
    current,
  );
  const resetState = recordChange(state, returned, "復帰", 2, 200, reset, 200);
  assert.equal(undoChange(resetState, 2, 300, 300).deliveries, after);
  assert.equal(undoChange(state, 1, 300, 300).deliveries, deliveries);
});
