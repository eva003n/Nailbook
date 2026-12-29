import type { Booking, ServiceCategory } from "@/lib/schemas";

/** Text on the pastel swatches stays dark in both themes. */
const ON_SWATCH = "#2b1d27";

/** Swatch colour + label for each service category (matches the Figma legend). */
export const SERVICE_CATEGORY_META: Record<ServiceCategory, { label: string; color: string; onColor: string }> = {
  MANICURE: { label: "Manicure", color: "var(--color-swatch-manicure)", onColor: ON_SWATCH },
  PEDICURE: { label: "Pedicure", color: "var(--color-swatch-pedicure)", onColor: ON_SWATCH },
  ENHANCEMENTS: { label: "Enhancements", color: "var(--color-swatch-enhancements)", onColor: "#ffffff" },
  NAIL_ART: { label: "Nail art", color: "var(--color-mauve)", onColor: ON_SWATCH },
  EXTENSIONS: { label: "Extensions", color: "var(--color-swatch-enhancements)", onColor: "#ffffff" },
  REMOVAL: { label: "Removal", color: "var(--color-swatch-removal)", onColor: ON_SWATCH },
  REPAIR: { label: "Repair", color: "var(--color-swatch-removal)", onColor: ON_SWATCH },
  TREATMENT: { label: "Treatment", color: "var(--color-swatch-pedicure)", onColor: ON_SWATCH },
};

export const FALLBACK_CATEGORY_META = { label: "Service", color: "var(--color-mauve)", onColor: ON_SWATCH };

/** Display name for a booking's services, e.g. "Gel manicure +1 more". */
export function bookingServiceLabel(booking: Booking): string {
  const [first, ...rest] = booking.services ?? [];
  if (!first) return booking.service?.name ?? "Nail service";
  return first.service.name + (rest.length > 0 ? ` +${rest.length} more` : "");
}

/** One technician does the whole visit. */
export function bookingTechnician(booking: Booking) {
  return booking.services?.[0]?.technician ?? null;
}
