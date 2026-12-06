import type { KeyboardEvent } from "react";

const singleLineInputTypes = new Set([
  "text",
  "search",
  "url",
  "tel",
  "email",
  "password",
  "number",
  "date",
  "month",
  "week",
  "time",
  "datetime-local",
]);

export function preventImplicitSubmit(event: KeyboardEvent<HTMLFormElement>) {
  const { target, nativeEvent } = event;
  if (
    event.key === "Enter" &&
    !nativeEvent.isComposing &&
    // Some IMEs report the commit key after isComposing becomes false.
    nativeEvent.keyCode !== 229 &&
    "tagName" in target &&
    target.tagName === "INPUT" &&
    "type" in target &&
    typeof target.type === "string" &&
    singleLineInputTypes.has(target.type)
  ) {
    event.preventDefault();
  }
}
