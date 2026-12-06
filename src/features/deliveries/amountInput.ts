export function formatAmountDigits(digits: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function parseAmountInput(value: string) {
  if (value === "") return undefined;
  const digits = value.replaceAll(",", "");
  const amount = Number(digits);
  return /^\d+$/.test(digits) && Number.isSafeInteger(amount) ? amount : NaN;
}

export function editAmountInput(
  previous: string,
  raw: string,
  caret: number,
  inputType: string,
) {
  if (raw && !/^[\d,]+$/.test(raw)) return { value: raw, caret };
  let digits = raw.replaceAll(",", "");
  let digitsBefore = raw.slice(0, caret).replaceAll(",", "").length;
  const separatorOnly =
    previous.length === raw.length + 1 &&
    digits === previous.replaceAll(",", "");
  // When the browser deletes only a grouping separator, delete the adjacent digit.
  if (
    separatorOnly &&
    inputType === "deleteContentBackward" &&
    digitsBefore > 0
  ) {
    digits = digits.slice(0, digitsBefore - 1) + digits.slice(digitsBefore);
    digitsBefore--;
  } else if (separatorOnly && inputType === "deleteContentForward") {
    digits = digits.slice(0, digitsBefore) + digits.slice(digitsBefore + 1);
  }

  const value = formatAmountDigits(digits);
  if (digitsBefore === 0) return { value, caret: 0 };
  let nextCaret = 0;
  while (digitsBefore > 0 && nextCaret < value.length) {
    if (value[nextCaret++] !== ",") digitsBefore--;
  }
  if (value[nextCaret] === "," && raw[caret - 1] === ",") nextCaret++;
  return { value, caret: nextCaret };
}
