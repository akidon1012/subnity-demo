import assert from "node:assert/strict";
import { test } from "node:test";
import { createExecutionLock } from "../src/components/executionLock.ts";

test("blocks duplicate execution synchronously until the operation completes", () => {
  const acquire = createExecutionLock();
  const complete = acquire("save");
  assert.equal(typeof complete, "function");
  assert.equal(acquire("save"), undefined);

  complete();
  const next = acquire("save");
  assert.equal(typeof next, "function");
  complete();
  assert.equal(acquire("save"), undefined);
  next();
});

test("isolates different targets and separate openings of the same form", () => {
  const acquire = createExecutionLock();
  const first = acquire("skip:1");
  const second = acquire("skip:2");
  assert.ok(first && second);
  assert.equal(acquire("skip:1"), undefined);
  assert.ok(createExecutionLock()("skip:1"));

  first();
  assert.ok(acquire("skip:1"));
  assert.equal(acquire("skip:2"), undefined);
  second();
});
