import assert from "node:assert/strict";
import { test } from "node:test";
import {
  editAmountInput,
  formatAmountDigits,
  parseAmountInput,
} from "../src/features/deliveries/amountInput.ts";

test("formats and parses amounts without changing validation", () => {
  assert.equal(formatAmountDigits("11990"), "11,990");
  assert.equal(parseAmountInput("16,960"), 16960);
  assert.equal(parseAmountInput(""), undefined);
  for (const invalid of ["1.5", "-10", "abc", "9007199254740992"]) {
    assert.ok(Number.isNaN(parseAmountInput(invalid)));
  }
});

test("keeps the cursor at the edited digit and handles deleting either side of a comma", () => {
  assert.deepEqual(editAmountInput("999", "9990", 4, "insertText"), {
    value: "9,990",
    caret: 5,
  });
  assert.deepEqual(editAmountInput("7,990", "7,9190", 4, "insertText"), {
    value: "79,190",
    caret: 4,
  });
  assert.deepEqual(
    editAmountInput("7,990", "7990", 1, "deleteContentBackward"),
    { value: "990", caret: 0 },
  );
  assert.deepEqual(
    editAmountInput("7,990", "7990", 1, "deleteContentForward"),
    { value: "790", caret: 1 },
  );
  assert.deepEqual(
    editAmountInput("7,990", ",990", 0, "deleteContentBackward"),
    { value: "990", caret: 0 },
  );
  assert.deepEqual(editAmountInput("7,990", "", 0, "deleteContentBackward"), {
    value: "",
    caret: 0,
  });
});
