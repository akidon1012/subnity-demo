import { planPrice, serviceCatalog } from "../services/catalog.ts";
import { deliveryWeekdays, type Contract } from "../services/contracts.ts";
import {
  dayToDate,
  deliveryWeekBounds,
  formatDay,
  isoDay,
  parseIsoDay,
} from "./dates.ts";
import { calculateDeliveryDeadline, type DeadlineRule } from "./deadline.ts";
import { calculateDeliveryDates } from "./schedule.ts";
import type { Delivery } from "./model.ts";

export function deadlineFields(day: number, rule: DeadlineRule) {
  const deadline = calculateDeliveryDeadline(isoDay(day), rule);
  return {
    deadline: parseIsoDay(deadline.date)!,
    deadlineTime: deadline.time,
    deadlineTimezone: deadline.timezone,
  };
}

function localMinute(now: number, timezone: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
}

export function deadlinePassed(delivery: Delivery, now: number) {
  const local = localMinute(now, delivery.deadlineTimezone ?? "Asia/Tokyo");
  return (
    local > `${isoDay(delivery.deadline)} ${delivery.deadlineTime ?? "23:59"}`
  );
}

export function newlyExpiredDeliveries(
  before: Delivery[],
  after: Delivery[],
  now: number,
) {
  const original = new Map(before.map((row) => [row.id, row]));
  return after.filter((row) => {
    const previous = original.get(row.id);
    return (
      previous &&
      previous !== row &&
      !deadlinePassed(previous, now) &&
      deadlinePassed(row, now)
    );
  });
}

export function duringDeliveryWeek(day: number, other: number) {
  const { first, last } = deliveryWeekBounds(day);
  return other >= first && other <= last;
}

export function generateDeliveries(contract: Contract): Delivery[] {
  const rule = serviceCatalog.get(contract.serviceId)?.deadlineRule;
  const start = parseIsoDay(contract.nextDate);
  if (!rule || start === undefined)
    throw new RangeError("Invalid contract schedule");
  return calculateDeliveryDates(
    contract.nextDate,
    contract.cycle,
    isoDay(start + 90),
  ).map((date, index) => {
    const day = parseIsoDay(date)!;
    return {
      id: `${contract.id}:${index + 1}`,
      subscriptionId: contract.id,
      sequence: index + 1,
      day,
      ...deadlineFields(day, rule),
      basePlanSnapshot: contract.plans,
      planAmount: planPrice(contract.serviceId, contract.plans[0]?.planId),
      contents: "—",
      status: "pending",
      skipCount: 0,
    };
  });
}

function contractRows(deliveries: Delivery[], contractId: string) {
  return deliveries
    .filter((row) => row.subscriptionId === contractId)
    .sort((a, b) => (a.sequence ?? a.day) - (b.sequence ?? b.day));
}

function protectedRow(row: Delivery, now: number) {
  return row.status === "done" || deadlinePassed(row, now);
}

type ScheduleResult =
  | { deliveries: Delivery[]; error?: never }
  | { error: string; deliveries?: never };

function replaceRows(deliveries: Delivery[], rows: Delivery[]): ScheduleResult {
  for (let i = 1; i < rows.length; i++) {
    const previous = rows[i - 1];
    const current = rows[i];
    const overlap = previous.day === current.day;
    if (previous.day >= current.day) {
      const status =
        previous.status === "done" || current.status === "done"
          ? "（対応完了済みの配送回を含みます）"
          : "";
      const reason = overlap
        ? `${formatDay(current.day)}の配送予定が重複しています`
        : `${formatDay(previous.day)}と${formatDay(current.day)}の配送順が逆転しています`;
      return {
        error: `配送予定を更新できませんでした。${reason}${status}。SUBNITYの配送予定は変更されていません。`,
      };
    }
  }
  const byId = new Map(rows.map((row) => [row.id, row]));
  return { deliveries: deliveries.map((row) => byId.get(row.id) ?? row) };
}

export function rescheduleDelivery(
  deliveries: Delivery[],
  contract: Contract,
  id: string,
  day: number,
  now: number,
): ScheduleResult {
  const settings = serviceCatalog.get(contract.serviceId);
  const rows = contractRows(deliveries, contract.id);
  const index = rows.findIndex((row) => row.id === id);
  const target = rows[index];
  if (
    !settings ||
    !target ||
    target.status === "done" ||
    target.skip ||
    settings.operations.dateChange === "none"
  )
    return { error: "この配送回は配送日を変更できません。" };
  if (target.day === day) return { deliveries };
  if (settings.operations.dateChange === "sameWeek") {
    if (!duringDeliveryWeek(target.day, day))
      return {
        error: "配送先の日付は月曜始まりの同じ週から選択してください。",
      };
    rows[index] = { ...target, day, individuallyRescheduled: true };
  } else {
    for (let i = index; i < rows.length; i++) {
      if (
        i > index &&
        (protectedRow(rows[i], now) ||
          rows[i].individuallyRescheduled ||
          rows[i].skip)
      )
        continue;
      const next = day + (i - index) * 7 * contract.cycle.every;
      rows[i] = {
        ...rows[i],
        day: next,
        ...deadlineFields(next, settings.deadlineRule),
        individuallyRescheduled: i === index,
      };
    }
  }
  return replaceRows(deliveries, rows);
}

export function recalculateContract(
  deliveries: Delivery[],
  before: Contract,
  after: Contract,
  now: number,
): ScheduleResult {
  const settings = serviceCatalog.get(after.serviceId);
  if (!settings) return { error: "配送設定が見つかりません。" };
  const rows = contractRows(deliveries, after.id);
  const today = parseIsoDay(
    localMinute(now, settings.deadlineRule.timezone).slice(0, 10),
  )!;
  const next = rows.findIndex((row) => row.day >= today && !row.skip);
  const cycleChanged =
    before.cycle.every !== after.cycle.every ||
    before.cycle.unit !== after.cycle.unit;
  const weekdayChanged = before.weekday !== after.weekday;
  const planChanged = before.plans[0]?.planId !== after.plans[0]?.planId;
  if (!cycleChanged && !weekdayChanged && !planChanged) return { deliveries };
  const start = rows.findIndex(
    (row, i) =>
      next >= 0 &&
      i >= next &&
      !protectedRow(row, now) &&
      !row.individuallyRescheduled &&
      !row.skip &&
      !(
        cycleChanged &&
        settings.operations.keepNextOnCycleChange &&
        i === next
      ),
  );
  const anchor = rows[start];
  const keepNext =
    cycleChanged && settings.operations.keepNextOnCycleChange && next >= 0;
  const interval = 7 * after.cycle.every;
  const weekday = deliveryWeekdays.indexOf(after.weekday ?? "");
  // Apply a changed weekday within the first eligible delivery's calendar week.
  const shift =
    anchor && weekdayChanged && weekday >= 0
      ? ((weekday + 6) % 7) - ((dayToDate(anchor.day).getUTCDay() + 6) % 7)
      : 0;
  return replaceRows(
    deliveries,
    rows.map((row, i) => {
      if (protectedRow(row, now) || row.skip) return row;
      const changesDate =
        (cycleChanged || weekdayChanged) &&
        start >= 0 &&
        i >= start &&
        !row.individuallyRescheduled;
      const day = changesDate
        ? keepNext
          ? rows[next].day + (i - next) * interval
          : anchor.day + shift + (i - start) * interval
        : row.day;
      if (day === row.day && !planChanged) return row;
      return {
        ...row,
        ...(day === row.day
          ? {}
          : { day, ...deadlineFields(day, settings.deadlineRule) }),
        ...(planChanged && !row.planOverride
          ? {
              basePlanSnapshot: after.plans,
              planAmount: planPrice(after.serviceId, after.plans[0]?.planId),
            }
          : {}),
      };
    }),
  );
}
