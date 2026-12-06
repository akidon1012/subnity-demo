export function createExecutionLock() {
  const active = new Set<string>();

  return function acquire(key: string) {
    if (active.has(key)) return undefined;
    active.add(key);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active.delete(key);
    };
  };
}
