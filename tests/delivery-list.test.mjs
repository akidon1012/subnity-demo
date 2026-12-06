import assert from "node:assert/strict";
import { test } from "node:test";
import { selectDeliveryLists } from "../src/features/deliveries/deliveryList.ts";

test("filters by contract and delivery day, keeping deadline order and original rows", () => {
  const today = 20;
  const otherContract = {
    subscriptionId: "two",
    day: 22,
    deadline: 17,
    status: "pending",
  };
  const future = {
    subscriptionId: "one",
    day: 23,
    deadline: 21,
    status: "pending",
  };
  const dueToday = {
    subscriptionId: "one",
    day: 20,
    deadline: 18,
    status: "pending",
  };
  const past = {
    subscriptionId: "one",
    day: 19,
    deadline: 19,
    status: "pending",
  };
  const completed = {
    subscriptionId: "one",
    day: 20,
    deadline: 15,
    status: "done",
  };
  const rows = Object.freeze([
    future,
    otherContract,
    dueToday,
    past,
    completed,
  ]);
  assert.deepEqual(selectDeliveryLists(rows, today, "one"), {
    pending: [dueToday, future],
    done: [completed],
  });
  assert.deepEqual(selectDeliveryLists(rows, today, ""), {
    pending: [otherContract, dueToday, future],
    done: [completed],
  });
  assert.equal(rows[3], past);
});
