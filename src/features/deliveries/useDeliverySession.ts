import { useEffect, useState } from "react";
import { today } from "./dates";
import { createDemoDeliveryState } from "./demoState";
import type { DeliveryState } from "./history";

export function useDeliverySession(isDemo: boolean) {
  const [state, setState] = useState<DeliveryState>(() =>
    isDemo
      ? createDemoDeliveryState(today(), Date.now())
      : { deliveries: [], contracts: [], undo: [], events: [] },
  );
  const [date, setDate] = useState(today);
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const tick = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  const notice = state.undo.at(-1);

  useEffect(() => {
    const now = new Date();
    const midnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    const refreshDate = () => setDate(today());
    const timeout = window.setTimeout(
      refreshDate,
      midnight.getTime() - now.getTime(),
    );
    document.addEventListener("visibilitychange", refreshDate);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", refreshDate);
    };
  }, [date]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(
      () => {
        setState((current) =>
          current.undo.at(-1)?.id === notice.id
            ? { ...current, undo: [] }
            : current,
        );
      },
      Math.max(0, notice.expiresAt - performance.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [notice]);

  return { state, setState, date, clock, notice };
}

export type DeliverySession = ReturnType<typeof useDeliverySession>;
