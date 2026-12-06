import { isoDay, parseIsoDay } from "./dates.ts";

export type Cycle = { every: number; unit: "day" | "week" | "month" };

export function calculateDeliveryDates(
  nextDate: string,
  cycle: Readonly<Cycle>,
  endDate: string,
): string[] {
  const start = parseIsoDay(nextDate);
  const end = parseIsoDay(endDate);
  if (start === undefined || end === undefined) {
    throw new RangeError(
      "Delivery dates must be valid YYYY-MM-DD calendar dates.",
    );
  }
  if (!Number.isSafeInteger(cycle.every) || cycle.every <= 0) {
    throw new RangeError(
      "Delivery cycle interval must be a positive safe integer.",
    );
  }
  if (cycle.unit !== "week") {
    throw new RangeError("Only weekly delivery cycles are supported.");
  }

  const interval = 7 * cycle.every;
  const dates: string[] = [];
  for (let day = start; day <= end; day += interval) {
    dates.push(isoDay(day));
  }
  return dates;
}
