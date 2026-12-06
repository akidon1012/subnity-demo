import { createDemoContracts } from "../services/contracts.ts";
import type { DeliveryState } from "./history.ts";
import { generateDeliveries } from "./recalculate.ts";

export function createDemoDeliveryState(
  today: number,
  now: number,
): DeliveryState {
  const contracts = createDemoContracts(today);
  const deliveries = contracts.flatMap((contract) =>
    generateDeliveries(contract).map((delivery, index) => {
      if (contract.serviceId !== "delipicks") return delivery;
      if (index === 0) return { ...delivery, status: "done" as const };
      if (index === 1) {
        return {
          ...delivery,
          status: "done" as const,
          skip: { skippedAt: now },
          skipCount: 1,
        };
      }
      return delivery;
    }),
  );
  return { contracts, deliveries, undo: [], events: [] };
}
