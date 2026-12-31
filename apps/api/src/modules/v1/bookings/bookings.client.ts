/** Who a booking is for. A walk-in may have no client record, or not even a name. */
export const WALK_IN_CONTACT = { select: { name: true, phone: true } } as const;

export interface BookingClient {
  id: string | null;
  name: string;
  phone: string | null;
  email: string | null;
}

export function clientOf(booking: {
  customer: { id: string; name: string; phone?: string; email?: string | null } | null;
  walkIn: { name: string | null; phone?: string | null } | null;
}): BookingClient {
  const { customer, walkIn } = booking;
  if (customer) return { id: customer.id, name: customer.name, phone: customer.phone ?? null, email: customer.email ?? null };
  return { id: null, name: walkIn?.name ?? "Walk-in", phone: walkIn?.phone ?? null, email: null };
}
