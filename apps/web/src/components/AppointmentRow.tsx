import { Link } from "react-router-dom";
import { ArrivedButton } from "@/components/ArrivedButton";
import Badge from "@/components/ui/Badge";
import { isExpected, minutesLate, type BookedEntry } from "@/lib/day";
import { formatTime } from "@/lib/format";
import { badgeStatuses, isConfirmed } from "@/lib/status";

interface AppointmentRowProps {
  entry: BookedEntry;
  /** Services, and who does them if that isn't obvious */
  details: string;
  now: Date;
  /** Leave the button out when a late client already has one on the same screen */
  hideButtonWhenLate?: boolean;
}

/** One visit in a day's list, with "They're here" when the client is due. */
export function AppointmentRow({ entry, details, now, hideButtonWhenLate }: AppointmentRowProps) {
  const { booking, startsAt } = entry;
  const late = minutesLate(entry, now);
  const badges = badgeStatuses(booking);
  const asks = isExpected({ ...booking, startsAt }, now) && !(hideButtonWhenLate && late !== null);

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-3.5 hover:bg-paper">
      <Link to={`/admin/bookings/${booking.id}`} className="flex min-w-0 flex-[1_1_100%] items-center gap-4 sm:flex-[1_1_240px]">
        <span className="w-19 shrink-0 font-semibold text-ink tabular-nums">{formatTime(startsAt)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-ink">{booking.customer.name}</span>
          <span className="block truncate text-[0.9375rem] text-ink-2">{details}</span>
        </span>
      </Link>
      <span className="flex w-full flex-wrap gap-1.5 pl-23 sm:w-auto sm:pl-0">
        {late !== null ? (
          <Badge variant="warning">{late} minutes late</Badge>
        ) : booking.arrivedAt && isConfirmed(booking.status) ? (
          <Badge variant="success">Here</Badge>
        ) : (
          <Badge kind="booking" status={badges.booking} />
        )}
        <Badge kind="payment" status={badges.payment} />
      </span>
      {asks && <ArrivedButton bookingId={booking.id} clientName={booking.customer.name} className="ml-23 sm:ml-0" />}
    </li>
  );
}
