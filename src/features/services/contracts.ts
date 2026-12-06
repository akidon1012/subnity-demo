import { dayToDate, deliveryWeekBounds, isoDay } from "../deliveries/dates.ts";
import { demoGroupId, services, subscriptions } from "../deliveries/demo.ts";
import type { DeliverySession } from "../deliveries/useDeliverySession";
import { serviceCatalog, type Cycle } from "./catalog.ts";
import type { PlanSelection } from "./plans";

export interface Contract {
  name?: string;
  deletedAt?: number;
  id: string;
  groupId: string;
  serviceId: string;
  plans: PlanSelection[];
  cycle: Cycle;
  nextDate: string;
  weekday?: string;
}

export type AppSession = DeliverySession & {
  activeGroupId: string;
};

export const deliveryWeekdays = ["日", "月", "火", "水", "木", "金", "土"];

export function createDemoContracts(today: number): Contract[] {
  const { last: sunday } = deliveryWeekBounds(today);
  const firstDays = new Map([
    ["tsukulio", sunday],
    ["mitsuboshi", today + 9],
    ["delipicks", sunday + 3],
  ]);
  return subscriptions.flatMap((subscription) => {
    if (
      subscription.groupId !== demoGroupId ||
      !serviceCatalog.has(subscription.serviceId)
    )
      return [];
    const service = services.find(({ id }) => id === subscription.serviceId);
    const day = firstDays.get(subscription.serviceId);
    if (!service || day === undefined) return [];
    return [
      {
        id: subscription.id,
        groupId: subscription.groupId,
        serviceId: subscription.serviceId,
        plans: subscription.basePlans?.map((plan) => ({ ...plan })) ?? [],
        cycle: {
          unit: "week",
          every: (subscription.intervalDays ?? service.cycleDays) / 7,
        },
        nextDate: isoDay(day),
        weekday: serviceCatalog.get(service.id)?.weekdays
          ? deliveryWeekdays[dayToDate(day).getUTCDay()]
          : undefined,
      },
    ];
  });
}
