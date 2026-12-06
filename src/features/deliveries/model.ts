import { samePlans, type PlanSelection } from "../services/plans.ts";

export interface Plan {
  id: string;
  name: string;
  contents: string;
  price: number;
}

const yen = new Intl.NumberFormat("ja-JP");

export function formatPlanPrice(price: number) {
  return `${yen.format(price)}円`;
}

export interface Service {
  id: string;
  name: string;
  cycleDays: number;
  deadlineDays: number;
  plans?: readonly Plan[];
}

export interface Subscription {
  id: string;
  groupId: string;
  serviceId: string;
  intervalDays?: number;
  contents: string;
  defaultPlanId?: string;
  basePlans?: PlanSelection[];
}

export interface Delivery {
  id: string;
  subscriptionId: string;
  day: number;
  deadline: number;
  deadlineTime?: string | null;
  deadlineTimezone?: string;
  sequence?: number;
  individuallyRescheduled?: boolean;
  basePlanSnapshot?: PlanSelection[];
  planAmount?: number;
  amountOverride?: number;
  note?: string;
  contents: string;
  planOverride?: PlanSelection[];
  plan?: {
    id: string;
    name: string;
    source: "default" | "override";
    price: number;
    priceOverride?: number;
  };
  status: "pending" | "done";
  skipCount: number;
  skip?: {
    skippedAt: number;
  };
}

export type DeliveryAction =
  | { type: "editDetails"; id: string; amount?: number; note: string }
  | { type: "complete" | "reopen" | "unskip"; id: string }
  | { type: "skip"; id: string; skippedAt: number }
  | { type: "changePlan"; id: string; planId: string }
  | {
      type: "changePlan";
      id: string;
      plans: PlanSelection[];
      planAmount?: number;
    }
  | { type: "reschedule"; id: string; day: number };

export function isWithinChangeDeadline(delivery: Delivery, today: number) {
  return delivery.status === "pending" && delivery.deadline >= today;
}

export function updateDeliveries(
  deliveries: Delivery[],
  action: DeliveryAction,
  subscription: Subscription,
  service: Service,
  basePlans = subscription.basePlans,
): Delivery[] {
  const current = deliveries.find((delivery) => delivery.id === action.id);
  if (!current) return deliveries;

  let updated: Delivery;
  switch (action.type) {
    case "editDetails":
      if (
        current.amountOverride === action.amount &&
        (current.note ?? "") === action.note
      )
        return deliveries;
      updated = {
        ...current,
        amountOverride: action.amount,
        note: action.note || undefined,
      };
      break;
    case "changePlan": {
      if ("plans" in action) {
        if (
          current.status !== "pending" ||
          !basePlans ||
          action.plans.length !== 1 ||
          samePlans(
            action.plans,
            current.planOverride ?? current.basePlanSnapshot ?? basePlans,
          )
        ) {
          return deliveries;
        }
        updated = { ...current };
        if (action.planAmount !== undefined)
          updated.planAmount = action.planAmount;
        if (samePlans(action.plans, basePlans)) {
          delete updated.planOverride;
          if (current.basePlanSnapshot) updated.basePlanSnapshot = basePlans;
        } else {
          updated.planOverride = action.plans.map((plan) => ({ ...plan }));
        }
        break;
      }
      const plan = service.plans?.find((plan) => plan.id === action.planId);
      if (
        current.status !== "pending" ||
        !plan ||
        current.plan?.id === plan.id
      ) {
        return deliveries;
      }
      updated = {
        ...current,
        contents: plan.contents,
        plan: {
          id: plan.id,
          name: plan.name,
          source:
            plan.id === subscription.defaultPlanId ? "default" : "override",
          price: plan.price,
        },
      };
      break;
    }
    case "skip": {
      if (current.skip) return deliveries;
      updated = {
        ...current,
        status: "done",
        skipCount: current.skipCount + 1,
        skip: {
          skippedAt: action.skippedAt,
        },
      };
      break;
    }
    case "unskip": {
      if (!current.skip) return deliveries;
      updated = { ...current, status: "pending" };
      delete updated.skip;
      break;
    }
    case "reschedule":
      if (current.skip) return deliveries;
      updated = {
        ...current,
        day: action.day,
        deadline: action.day - service.deadlineDays,
        status: "pending",
      };
      break;
    case "complete":
    case "reopen": {
      if (action.type === "reopen" && current.skip) return deliveries;
      const status = action.type === "complete" ? "done" : "pending";
      if (current.status === status) return deliveries;
      updated = { ...current, status };
      break;
    }
  }
  return deliveries.map((delivery) =>
    delivery === current ? updated : delivery,
  );
}
