import type { Delivery, DeliveryAction } from "./model";
import type { Contract } from "../services/contracts";

interface UndoEntry {
  id: number;
  before: Delivery[];
  beforeContracts?: Contract[];
  message: string;
  expiresAt: number;
  event: DeliveryEvent;
}

interface DeliveryEvent {
  id: number;
  deliveryId: string;
  type: DeliveryAction["type"] | "undo" | "contract" | "deleteContract";
  before?: Delivery;
  after?: Delivery;
  affected?: { before?: Delivery; after?: Delivery }[];
  contract?: { before?: Contract; after?: Contract };
  createdAt: number;
  undoesEventId?: number;
}

export interface DeliveryState {
  contracts: Contract[];
  error?: string;
  deliveries: Delivery[];
  undo: UndoEntry[];
  events: DeliveryEvent[];
}

export const undoDuration = 8_000;

export function recordChange(
  state: DeliveryState,
  deliveries: Delivery[],
  message: string,
  id: number,
  now: number,
  action: DeliveryAction,
  createdAt: number,
): DeliveryState {
  const before = state.deliveries.find((delivery) => delivery.id === action.id);
  const after = deliveries.find((delivery) => delivery.id === action.id);
  if (!before || !after || before === after) return state;

  const event: DeliveryEvent = {
    id: state.events.length + 1,
    deliveryId: action.id,
    type: action.type,
    before,
    after,
    createdAt,
    affected: deliveries.flatMap((after, i) =>
      after !== state.deliveries[i]
        ? [{ before: state.deliveries[i], after }]
        : [],
    ),
  };
  return {
    ...state,
    deliveries,
    events: [...state.events, event],
    undo: [
      ...state.undo.filter((entry) => entry.expiresAt > now),
      {
        id,
        before: state.deliveries,
        message,
        expiresAt: now + undoDuration,
        event,
      },
    ],
  };
}

export function recordContractChange(
  state: DeliveryState,
  contract: Contract,
  deliveries: Delivery[],
  now: number,
  createdAt: number,
): DeliveryState {
  const before = state.contracts.find(({ id }) => id === contract.id);
  const id = state.events.length + 1;
  const original = new Map(state.deliveries.map((row) => [row.id, row]));
  const event: DeliveryEvent = {
    id,
    deliveryId: "",
    type: "contract",
    contract: { before, after: contract },
    affected: deliveries.flatMap((after) => {
      const old = original.get(after.id);
      return old === after ? [] : [{ before: old, after }];
    }),
    createdAt,
  };
  return {
    ...state,
    error: undefined,
    deliveries,
    contracts: before
      ? state.contracts.map((item) =>
          item.id === contract.id ? contract : item,
        )
      : [...state.contracts, contract],
    events: [...state.events, event],
    undo: [
      ...state.undo.filter((entry) => entry.expiresAt > now),
      {
        id,
        before: state.deliveries,
        beforeContracts: state.contracts,
        event,
        expiresAt: now + undoDuration,
        message: before ? "契約内容を更新しました。" : "契約を登録しました。",
      },
    ],
  };
}

export function undoChange(
  state: DeliveryState,
  id: number,
  now: number,
  createdAt: number,
): DeliveryState {
  const entry = state.undo.at(-1);
  if (!entry || entry.id !== id || entry.expiresAt <= now) return state;

  return {
    ...state,
    contracts: entry.beforeContracts ?? state.contracts,
    deliveries: entry.before,
    events: [
      ...state.events,
      {
        id: state.events.length + 1,
        deliveryId: entry.event.deliveryId,
        type: "undo",
        before: entry.event.after,
        after: entry.event.before,
        affected: entry.event.affected?.map(({ before, after }) => ({
          before: after,
          after: before,
        })),
        contract: entry.event.contract && {
          before: entry.event.contract.after,
          after: entry.event.contract.before,
        },
        createdAt,
        undoesEventId: entry.event.id,
      },
    ],
    undo: state.undo.slice(0, -1).filter((entry) => entry.expiresAt > now),
  };
}
