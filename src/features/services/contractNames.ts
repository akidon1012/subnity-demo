import { services } from "../deliveries/demo.ts";

export const contractNameLimit = 10;
const characters = new Intl.Segmenter("ja", { granularity: "grapheme" });
const serviceNames = new Map(services.map(({ id, name }) => [id, name]));

export function contractNameLength(value: string) {
  return Array.from(characters.segment(value.trim())).length;
}

export function contractDisplayNames(
  contracts: readonly { id: string; serviceId: string; name?: string }[],
) {
  const totals = new Map<string, number>();
  const ordinals = new Map<string, number>();
  for (const { serviceId } of contracts) {
    totals.set(serviceId, (totals.get(serviceId) ?? 0) + 1);
  }

  return new Map(
    contracts.map(({ id, serviceId, name }) => {
      const ordinal = (ordinals.get(serviceId) ?? 0) + 1;
      ordinals.set(serviceId, ordinal);
      const suffix =
        name?.trim() ||
        ((totals.get(serviceId) ?? 0) > 1 ? `契約${ordinal}` : "");
      const serviceName = serviceNames.get(serviceId) ?? serviceId;
      return [id, suffix ? `${serviceName}・${suffix}` : serviceName];
    }),
  );
}
