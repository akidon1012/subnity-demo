export type PlanOption = { id: string; name: string };
export type PlanSelection = { planId: string };

export function samePlans(
  a: readonly PlanSelection[],
  b: readonly PlanSelection[],
) {
  return a.length === b.length && a[0]?.planId === b[0]?.planId;
}

export function describePlans(
  options: readonly PlanOption[],
  plans: readonly PlanSelection[],
) {
  return options.find(({ id }) => id === plans[0]?.planId)?.name;
}
