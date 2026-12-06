import type { Contract } from "../services/contracts.ts";
import {
  contractNameLength,
  contractNameLimit,
} from "../services/contractNames.ts";
import { samePlans } from "../services/plans.ts";
import { recordContractChange, type DeliveryState } from "./history.ts";
import {
  deadlinePassed,
  generateDeliveries,
  recalculateContract,
} from "./recalculate.ts";

export function contractDeliveriesToDelete(
  deliveries: DeliveryState["deliveries"],
  contractId: string,
  now: number,
) {
  return deliveries.filter(
    (row) => row.subscriptionId === contractId && !deadlinePassed(row, now),
  );
}

export function deleteContract(
  state: DeliveryState,
  contractId: string,
  groupId: string,
  now: number,
): DeliveryState {
  const contract = state.contracts.find(
    ({ id, deletedAt }) => id === contractId && deletedAt === undefined,
  );
  if (!contract || contract.groupId !== groupId) {
    return {
      ...state,
      error: "契約を削除できませんでした。対象の契約を確認してください。",
    };
  }
  const deleted = { ...contract, deletedAt: now };
  const removed = contractDeliveriesToDelete(state.deliveries, contractId, now);
  const removedIds = new Set(removed.map(({ id }) => id));
  const belongsToContract = (row: DeliveryState["deliveries"][number]) =>
    row.subscriptionId === contractId;
  const deliveries = state.deliveries.filter(({ id }) => !removedIds.has(id));
  const retained = deliveries.filter(belongsToContract);
  const contracts = state.contracts.map((item) =>
    item.id === contractId ? deleted : item,
  );

  return {
    ...state,
    contracts,
    deliveries,
    events: [
      ...state.events,
      {
        id: state.events.length + 1,
        deliveryId: "",
        type: "deleteContract",
        contract: { before: contract, after: deleted },
        affected: removed.map((before) => ({ before })),
        createdAt: now,
      },
    ],
    // Older snapshots must preserve the deletion and any retained deliveries.
    undo: state.undo
      .filter(
        ({ event }) =>
          event.contract?.after?.id !== contractId &&
          !event.affected?.some(
            ({ before, after }) =>
              (before && belongsToContract(before)) ||
              (after && belongsToContract(after)),
          ),
      )
      .map((entry) => ({
        ...entry,
        before: [
          ...entry.before.filter((row) => !belongsToContract(row)),
          ...retained,
        ],
        beforeContracts: entry.beforeContracts && [
          ...entry.beforeContracts.filter(({ id }) => id !== contractId),
          deleted,
        ],
      })),
  };
}

export function saveContract(
  state: DeliveryState,
  contract: Contract,
  timestamp: number,
  now: number,
) {
  const name = contract.name?.trim() || undefined;
  if (name && contractNameLength(name) > contractNameLimit) {
    return {
      ...state,
      error: `契約名は${contractNameLimit}文字以内で入力してください。`,
    };
  }
  const saved = { ...contract, name };
  const before = state.contracts.find(({ id }) => id === contract.id);
  if (before?.deletedAt !== undefined) {
    return { ...state, error: "削除済みの契約は更新できません。" };
  }
  if (!before) {
    const generated = generateDeliveries(contract);
    return recordContractChange(
      state,
      saved,
      [...state.deliveries, ...generated],
      timestamp,
      now,
    );
  }
  const scheduleChanged =
    before.cycle.every !== saved.cycle.every ||
    before.cycle.unit !== saved.cycle.unit ||
    before.weekday !== saved.weekday ||
    !samePlans(before.plans, saved.plans);
  const result = scheduleChanged
    ? recalculateContract(state.deliveries, before, saved, now)
    : { deliveries: state.deliveries, error: undefined };
  return result.error !== undefined
    ? { ...state, error: result.error }
    : recordContractChange(state, saved, result.deliveries, timestamp, now);
}
