import { services } from "../deliveries/demo.ts";
import type { DeadlineRule } from "../deliveries/deadline";
import type { Cycle } from "../deliveries/schedule";
import type { PlanOption } from "./plans";

interface ServiceSettings {
  cycles: readonly Cycle[];
  deadlineRule: DeadlineRule;
  weekdays?: readonly string[];
  operations: {
    dateChange: "none" | "sameWeek" | "rebase";
    skip: boolean;
    unskip: boolean;
    planChange: boolean;
    keepNextOnCycleChange?: boolean;
    confirmNewlyExpiredOnDateChange?: boolean;
  };
}

type Plan = PlanOption & { serviceId: string; price: number };

function weekly(...weeks: number[]): Cycle[] {
  return weeks.map((every) => ({ every, unit: "week" }));
}

// Provisional standard deadline rules for the prototype preview.
const settings = new Map<string, ServiceSettings>([
  [
    "tsukulio",
    {
      cycles: weekly(1),
      weekdays: ["月", "火", "水", "木", "金", "土", "日"],
      operations: {
        dateChange: "none",
        skip: true,
        unskip: true,
        planChange: true,
      },
      deadlineRule: {
        kind: "week_relative",
        weekStart: 1,
        weekOffset: -1,
        deadlineWeekday: 3,
        deadlineTime: "23:59",
        timezone: "Asia/Tokyo",
      },
    },
  ],
  [
    "mitsuboshi",
    {
      cycles: weekly(1, 2, 3, 4),
      operations: {
        dateChange: "rebase",
        skip: false,
        unskip: false,
        planChange: false,
        keepNextOnCycleChange: true,
        confirmNewlyExpiredOnDateChange: true,
      },
      deadlineRule: {
        kind: "days_before_delivery",
        daysBefore: 7,
        timezone: "Asia/Tokyo",
      },
    },
  ],
  [
    "delipicks",
    {
      cycles: weekly(1, 2, 3),
      weekdays: ["月", "火", "水", "木", "金", "土", "日"],
      operations: {
        dateChange: "sameWeek",
        skip: true,
        unskip: true,
        planChange: false,
      },
      deadlineRule: {
        kind: "week_relative",
        weekStart: 1,
        weekOffset: -1,
        deadlineWeekday: 0,
        deadlineTime: "23:59",
        timezone: "Asia/Tokyo",
      },
    },
  ],
]);

export const serviceCatalog = new Map(
  services.flatMap(({ id, name }) => {
    const config = settings.get(id);
    return config ? [[id, { id, name, ...config }] as const] : [];
  }),
);

export const planCatalog: readonly Plan[] = [
  {
    id: "tsukulio-2x3",
    serviceId: "tsukulio",
    name: "2人前×3食",
    price: 7990,
  },
  {
    id: "tsukulio-2x5",
    serviceId: "tsukulio",
    name: "2人前×5食",
    price: 11990,
  },
  {
    id: "tsukulio-4x3",
    serviceId: "tsukulio",
    name: "4人前×3食",
    price: 10690,
  },
  {
    id: "tsukulio-4x5",
    serviceId: "tsukulio",
    name: "4人前×5食",
    price: 16960,
  },
  { id: "mitsuboshi-7", serviceId: "mitsuboshi", name: "7食", price: 6485 },
  { id: "mitsuboshi-14", serviceId: "mitsuboshi", name: "14食", price: 11458 },
  { id: "mitsuboshi-21", serviceId: "mitsuboshi", name: "21食", price: 14918 },
];

export function formatCycle({ every, unit }: Cycle) {
  if (unit === "week" && every === 1) return "毎週";
  return `${every}${{ day: "日", week: "週間", month: "か月" }[unit]}ごと`;
}

export function plansForService(serviceId: string) {
  return planCatalog.filter((plan) => plan.serviceId === serviceId);
}

export function planPrice(serviceId: string, planId?: string) {
  return planCatalog.find(
    (plan) => plan.serviceId === serviceId && plan.id === planId,
  )?.price;
}

export type { Cycle };
