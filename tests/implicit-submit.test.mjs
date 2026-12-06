import assert from "node:assert/strict";
import { test } from "node:test";
import { preventImplicitSubmit } from "../src/components/preventImplicitSubmit.ts";

function preventsDefault(tagName, type, key = "Enter", nativeEvent = {}) {
  let prevented = false;
  preventImplicitSubmit({
    key,
    target: { tagName, type },
    nativeEvent,
    preventDefault() {
      prevented = true;
    },
  });
  return prevented;
}

test("blocks implicit Enter submission from single-line inputs", () => {
  for (const type of ["text", "email", "password", "number"]) {
    assert.equal(preventsDefault("INPUT", type), true);
  }
});

test("preserves IME composition and normal keyboard interaction", () => {
  assert.equal(
    preventsDefault("INPUT", "text", "Enter", { isComposing: true }),
    false,
  );
  assert.equal(
    preventsDefault("INPUT", "text", "Enter", { keyCode: 229 }),
    false,
  );
  assert.equal(preventsDefault("INPUT", "text", " "), false);
  for (const [tagName, type] of [
    ["TEXTAREA", "textarea"],
    ["SELECT", "select-one"],
    ["INPUT", "checkbox"],
    ["INPUT", "radio"],
    ["INPUT", "submit"],
    ["BUTTON", "submit"],
    ["SPAN", undefined],
  ]) {
    assert.equal(preventsDefault(tagName, type), false);
  }
});
