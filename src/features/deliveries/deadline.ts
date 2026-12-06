import { dayToDate, isoDay, parseIsoDay } from "./dates.ts";

// Weekdays use JavaScript's convention: Sunday is 0, Saturday is 6.
type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type DeadlineRule = { timezone: string } & (
  | {
      kind: "week_relative";
      weekStart: Weekday;
      weekOffset: number;
      deadlineWeekday: Weekday;
      deadlineTime: string;
    }
  | {
      kind: "days_before_delivery";
      daysBefore: number;
      deadlineTime?: string;
    }
);

export type DeliveryDeadline = {
  date: string;
  time: string | null;
  timezone: string;
};

function daysSinceWeekStart(weekday: number, weekStart: Weekday) {
  return (weekday - weekStart + 7) % 7;
}

function isWeekday(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= 6;
}

export function calculateDeliveryDeadline(
  deliveryDate: string,
  rule: Readonly<DeadlineRule>,
): DeliveryDeadline {
  const deliveryDay = parseIsoDay(deliveryDate);
  if (deliveryDay === undefined) {
    throw new RangeError("Delivery date must be a valid YYYY-MM-DD date.");
  }
  if (typeof rule.timezone !== "string" || !rule.timezone) {
    throw new RangeError("A deadline time zone is required.");
  }
  // Validate the named zone without consulting the host time zone.
  new Intl.DateTimeFormat("en", { timeZone: rule.timezone });

  const time = rule.deadlineTime;
  if (
    (rule.kind === "week_relative" || time !== undefined) &&
    (typeof time !== "string" ||
      !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(time))
  ) {
    throw new RangeError("Deadline time must be in HH:mm format.");
  }

  let day: number;
  switch (rule.kind) {
    case "week_relative": {
      if (
        !isWeekday(rule.weekStart) ||
        !isWeekday(rule.deadlineWeekday) ||
        !Number.isSafeInteger(rule.weekOffset * 7) ||
        !Number.isSafeInteger(rule.weekOffset)
      ) {
        throw new RangeError("Invalid deadline week settings.");
      }
      const weekday = dayToDate(deliveryDay).getUTCDay();
      day =
        deliveryDay -
        daysSinceWeekStart(weekday, rule.weekStart) +
        rule.weekOffset * 7 +
        daysSinceWeekStart(rule.deadlineWeekday, rule.weekStart);
      break;
    }
    case "days_before_delivery":
      if (!Number.isSafeInteger(rule.daysBefore) || rule.daysBefore < 0) {
        throw new RangeError(
          "Deadline days before delivery must be a nonnegative integer.",
        );
      }
      day = deliveryDay - rule.daysBefore;
      break;
    default:
      throw new RangeError("Unsupported deadline rule.");
  }
  const date = isoDay(day);
  if (parseIsoDay(date) !== day) {
    throw new RangeError("Deadline is outside the supported calendar range.");
  }
  return { date, time: time ?? null, timezone: rule.timezone };
}
