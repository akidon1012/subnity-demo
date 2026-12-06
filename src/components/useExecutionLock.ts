import { useLayoutEffect, useState } from "react";
import { createExecutionLock } from "./executionLock";

export function useExecutionLock(releaseAfterCommit = false) {
  const [acquire] = useState(createExecutionLock);
  const [pending, setPending] = useState(new Map<string, () => void>());

  useLayoutEffect(() => {
    if (!releaseAfterCommit || pending.size === 0) return;
    // The update and its UI have committed. Release outside the layout effect.
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) for (const release of pending.values()) release();
    });
    return () => {
      cancelled = true;
    };
  }, [pending, releaseAfterCommit]);

  function start(key: string) {
    const unlock = acquire(key);
    if (!unlock) return undefined;

    const release = () => {
      unlock();
      setPending((current) => {
        if (current.get(key) !== release) return current;
        const next = new Map(current);
        next.delete(key);
        return next;
      });
    };
    setPending((current) => new Map(current).set(key, release));
    return release;
  }

  return { start, pending };
}
