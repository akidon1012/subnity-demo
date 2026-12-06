import type { Delivery, Service, Subscription } from "./model";

// Prototype values only. These are not actual service policies.
export const services: Service[] = [
  { id: "tsukulio", name: "ツクリオ", cycleDays: 7, deadlineDays: 4 },
  { id: "mitsuboshi", name: "三ツ星ファーム", cycleDays: 14, deadlineDays: 5 },
  { id: "delipicks", name: "DELIPICKS", cycleDays: 14, deadlineDays: 6 },
  {
    id: "demo-meals",
    name: "おうちごはん便",
    cycleDays: 7,
    deadlineDays: 3,
    // Fictional service and prices for the prototype only.
    plans: [
      { id: "demo-4", name: "4食セット", contents: "4食セット", price: 3200 },
      { id: "demo-6", name: "6食セット", contents: "6食セット", price: 4500 },
    ],
  },
];

export const demoGroupId = "demo-group";

export const subscriptions: Subscription[] = [
  {
    id: "weekly-meals",
    groupId: demoGroupId,
    serviceId: "tsukulio",
    contents: "2人分 × 3食",
    basePlans: [{ planId: "tsukulio-2x3" }],
  },
  {
    id: "frozen-meals",
    groupId: demoGroupId,
    serviceId: "mitsuboshi",
    intervalDays: 21,
    contents: "7食セット",
    basePlans: [{ planId: "mitsuboshi-7" }],
  },
  {
    id: "deli-meals",
    groupId: demoGroupId,
    serviceId: "delipicks",
    contents: "—",
  },
  {
    id: "due-today-meals",
    groupId: demoGroupId,
    serviceId: "demo-meals",
    contents: "4食セット",
    defaultPlanId: "demo-4",
  },
];

export function createDemoDeliveries(today: number): Delivery[] {
  return subscriptions.map((subscription, index) => {
    const deadline = today + [1, 4, 8, 0][index];
    const service = services[index];
    const plan = service.plans?.find(
      (plan) => plan.id === subscription.defaultPlanId,
    );
    return {
      id: subscription.id + ":first",
      subscriptionId: subscription.id,
      day: deadline + service.deadlineDays,
      deadline,
      contents: plan?.contents ?? subscription.contents,
      plan: plan && {
        id: plan.id,
        name: plan.name,
        source: "default",
        price: plan.price,
      },
      skipCount: 0,
      status: index === 2 ? "done" : "pending",
    };
  });
}
