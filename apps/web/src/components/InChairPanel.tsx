import { Panel } from "@/components/ui/Panel";
import { TextLink } from "@/components/ui/TextButton";
import { inChair } from "@/lib/day";
import { formatTime } from "@/lib/format";
import type { CalendarDay } from "@/lib/schemas";

/** Who is being served. Payment is taken on the booking page. */
export function InChairPanel({ day, now, className }: { day: CalendarDay | undefined; now: Date; className?: string }) {
  const rows = (day?.technicians ?? []).flatMap((technician) => {
    const entry = inChair(technician, now);
    return entry ? [{ technician, entry }] : [];
  });
  return (
    <Panel title="In the chair now" className={className}>
      {rows.length === 0 ? (
        <p className="border-t border-line pt-4 text-[0.9375rem] text-ink-2">Nobody right now.</p>
      ) : (
        <ul>
          {rows.map(({ technician, entry: { id, kind, endsAt, booking } }) => (
            <li key={id} className="flex items-center justify-between gap-3 border-t border-line py-2.5">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-ink">{booking.customer.name}{kind === "WALK_IN" && booking.customer.name !== "Walk-in" && " (walk-in)"}</span>
                <span className="block text-[0.9375rem] text-ink-2">{technician.name}, until {formatTime(endsAt)}</span>
              </span>
              {booking.limited ? null : (
                <TextLink to={`/admin/bookings/${booking.id}`} label={`Check out ${booking.customer.name}`} className="shrink-0">Check out</TextLink>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
