import assert from "node:assert/strict";
import { test } from "node:test";
import { saveContract } from "../src/features/deliveries/contractUpdate.ts";
import { selectDeliveryLists } from "../src/features/deliveries/deliveryList.ts";
import {
  contractDisplayNames,
  contractNameLength,
} from "../src/features/services/contractNames.ts";

test("uses contract order for fallback names and allows duplicate display names", () => {
  const one = { id: "a", serviceId: "mitsuboshi" };
  const two = { id: "b", serviceId: "mitsuboshi", name: "　 " };
  const single = { id: "c", serviceId: "tsukulio" };
  assert.deepEqual(
    [...contractDisplayNames([one, two, single])],
    [
      ["a", "三ツ星ファーム・契約1"],
      ["b", "三ツ星ファーム・契約2"],
      ["c", "ツクリオ"],
    ],
  );
  assert.deepEqual(
    [
      ...contractDisplayNames([
        { ...one, name: "母用" },
        { ...two, name: "母用" },
      ]),
    ],
    [
      ["a", "三ツ星ファーム・母用"],
      ["b", "三ツ星ファーム・母用"],
    ],
  );
  assert.equal(
    contractDisplayNames([one, { ...two, name: "母用" }]).get("a"),
    "三ツ星ファーム・契約1",
  );
  const rows = [
    { subscriptionId: "a", day: 5, status: "pending" },
    { subscriptionId: "b", day: 5, status: "pending" },
  ];
  assert.deepEqual(selectDeliveryLists(rows, 5, "b").pending, [rows[1]]);
});

test("validates the trimmed name and leaves deliveries intact when renaming or clearing", () => {
  const now = Date.parse("2026-11-20T00:00:00+09:00");
  const contract = {
    id: "test",
    groupId: "group",
    serviceId: "mitsuboshi",
    nextDate: "2026-12-03",
    cycle: { unit: "week", every: 1 },
    plans: [{ planId: "mitsuboshi-7" }],
  };
  const initial = saveContract(
    { contracts: [], deliveries: [], events: [], undo: [] },
    contract,
    1,
    now,
  );
  assert.equal(initial.contracts[0].name, undefined);
  assert.equal(contractNameLength(" １２あabc👩‍👧 "), 7);
  const renamed = saveContract(
    initial,
    { ...contract, name: "　自分用 " },
    2,
    now,
  );
  assert.equal(renamed.contracts[0].name, "自分用");
  assert.equal(renamed.deliveries, initial.deliveries);
  const cleared = saveContract(renamed, { ...contract, name: "　 " }, 3, now);
  assert.equal(cleared.contracts[0].name, undefined);
  assert.equal(cleared.deliveries, initial.deliveries);
  const rejected = saveContract(
    cleared,
    { ...contract, name: "あ".repeat(11) },
    4,
    now,
  );
  assert.match(rejected.error, /10文字/);
  assert.equal(rejected.contracts, cleared.contracts);
  assert.equal(rejected.events, cleared.events);
});
