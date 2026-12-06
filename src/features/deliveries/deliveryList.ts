import type { Delivery } from "./model.ts";

export function selectDeliveryLists(
  deliveries: readonly Delivery[],
  day: number,
  contractId: string,
) {
  const visible = deliveries.filter(
    (delivery) =>
      delivery.day >= day &&
      (!contractId || delivery.subscriptionId === contractId),
  );
  return {
    pending: visible
      .filter(({ status }) => status === "pending")
      .sort(
        (a, b) =>
          a.deadline - b.deadline ||
          (a.deadlineTime ?? "23:59").localeCompare(b.deadlineTime ?? "23:59"),
      ),
    done: visible
      .filter(({ status }) => status === "done")
      .sort((a, b) => a.day - b.day),
  };
}
