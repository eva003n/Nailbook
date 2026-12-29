import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";
import { bookedEntries, clamp, closedBlocks } from "@/lib/day";
import { formatTime } from "@/lib/format";
import { bookingStatusDisplay, isConfirmed } from "@/lib/status";
import type { BookingStatus, CalendarTechnician } from "@/lib/schemas";
import { HOUR_HEIGHT } from "./layout";

interface TechnicianColumnProps {
  technician: CalendarTechnician;
  date: string;
  /** Minutes since midnight */
  from: number;
  to: number;
  nowTop: number | null;
}

function blockColour(status: BookingStatus): string {
  if (status === "PENDING") return "bg-block-waiting text-block-waiting-ink";
  if (isConfirmed(status)) return "bg-petal-2 text-ink";
  return "bg-success-bg text-success";
}

/** Bookings, clean-up time and blocked time for one person. */
export function TechnicianColumn({ technician, date, from, to, nowTop }: TechnicianColumnProps) {
  const px = (minutes: number) => (minutes / 60) * HOUR_HEIGHT;
  const place = (block: { from: number; to: number }) => ({ top: px(block.from - from) + 1, height: px(block.to - block.from) - 2 });

  return (
    <div className="relative border-l border-line" style={{ height: px(to - from) }}>
      {Array.from({ length: (to - from) / 60 }, (_, i) => (
        <div key={i} className="border-t border-line" style={{ height: HOUR_HEIGHT }} aria-hidden="true" />
      ))}

      {closedBlocks(technician, date, from, to).map((block) => (
        <div key={block.key} className="hatched absolute inset-x-1 rounded-[10px] p-2" style={place(block)}>
          <span className="rounded-md bg-surface-raised px-2 py-0.5 text-sm font-medium text-ink-2">{block.label}</span>
        </div>
      ))}

      {nowTop !== null && <div className="absolute inset-x-0 z-0 border-t-2 border-error" style={{ top: nowTop }} aria-hidden="true" />}

      {bookedEntries(technician).map((entry) => {
        const { booking } = entry;
        const block = clamp(entry.startsAt, entry.endsAt, date, from, to);
        const cleanUp = clamp(entry.endsAt, entry.busyUntil, date, from, to);
        const times = `${formatTime(entry.startsAt)} to ${formatTime(entry.endsAt)}`;
        const status = bookingStatusDisplay(booking.status).label;
        const service = booking.services.map((s) => s.name).join(", ");
        return (
          <div key={entry.id}>
            <Link
              to={`/admin/bookings/${booking.id}`}
              aria-label={`${booking.customer.name}, ${times}, ${service}, ${status}`}
              className={cn(
                "absolute inset-x-1 z-10 flex flex-col overflow-hidden rounded-[10px] px-3 py-2 text-sm leading-5 transition-[filter] hover:brightness-95",
                blockColour(booking.status),
              )}
              style={place(block)}
            >
              <span className="truncate font-bold">{booking.customer.name}</span>
              <span className="truncate">{times.replace(/ [AP]M/g, "")}</span>
              <span className="truncate">{service}</span>
              <span className="truncate font-semibold">{status}</span>
            </Link>
            {cleanUp.to > cleanUp.from && (
              <div className="absolute inset-x-1 rounded-[5px] bg-petal" style={place(cleanUp)} aria-hidden="true" />
            )}
          </div>
        );
      })}
    </div>
  );
}
