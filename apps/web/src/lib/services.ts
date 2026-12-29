import type { Service, Technician } from "@/lib/schemas";

export function totals(services: Pick<Service, "durationMinutes" | "priceKes">[]) {
  return services.reduce(
    (sum, s) => ({ minutes: sum.minutes + s.durationMinutes, priceKes: sum.priceKes + s.priceKes }),
    { minutes: 0, priceKes: 0 },
  );
}

/** One technician does the whole visit, so they must do every service. */
export function whoCanDo<T extends Pick<Technician, "serviceIds">>(team: T[], serviceIds: string[]): T[] {
  return team.filter((t) => serviceIds.every((id) => t.serviceIds.includes(id)));
}
