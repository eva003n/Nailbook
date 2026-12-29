import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarHeart } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import { RunningLateSheet } from "@/components/RunningLateSheet";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { Panel } from "@/components/ui/Panel";
import { TextLink } from "@/components/ui/TextButton";
import { useCalendarDay } from "@/hooks/useTechnicians";
import { useNow } from "@/hooks/useNow";
import { useAuthStore } from "@/store/auth.store";
import { bookedEntries, closedBlocks, inChair } from "@/lib/day";
import { formatDateShort, formatTime, plural } from "@/lib/format";
import { badgeStatuses, isConfirmed } from "@/lib/status";
import { nairobiDay, nairobiTime } from "@/lib/time";

function clockOf(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** A technician's own appointments, in order, with their break. */
export function MyDay() {
  const now = useNow();
  const [tellingLate, setTellingLate] = useState(false);
  const date = nairobiDay(now);
  const userId = useAuthStore((s) => s.user?.id);
  const { data: day, isLoading, error, refetch } = useCalendarDay(date);
  const me = day?.technicians.find((t) => t.userId === userId);

  const header = <PageHeader title="My day" subtitle={`${formatDateShort(now.toISOString())}, ${formatTime(now.toISOString())}`} action={me && <TextLink to="/admin/time-off">Ask for time off</TextLink>} />;

  if (error) {
    return (
      <StaffPage>
        {header}
        <ErrorState heading="Couldn't load your day" message="Check your connection and try again." onRetry={() => void refetch()} />
      </StaffPage>
    );
  }
  if (isLoading) {
    return (
      <StaffPage>
        {header}
        <Skeleton height={150} />
        <Skeleton height={260} />
      </StaffPage>
    );
  }
  if (!day || !me) {
    return (
      <StaffPage>
        {header}
        <Panel>
          <EmptyState
            icon={CalendarHeart}
            heading="Your login isn't linked to a technician"
            description="Ask the owner to choose your login in Settings, under Team. You can still use the calendar."
            action={<TextLink to="/admin/calendar">Open calendar</TextLink>}
          />
        </Panel>
      </StaffPage>
    );
  }

  const current = inChair(me, now);
  const bookings = bookedEntries(me);
  // Whoever comes next is the one who has to wait.
  const next = bookings.find((e) => isConfirmed(e.booking.status) && Date.parse(e.startsAt) > now.getTime() - 30 * 60_000 && e !== current);
  const breaks = closedBlocks(me, date, 0, 1440).filter((b) => !["before", "after", "off"].includes(b.key));
  const rows = [
    ...bookings.map((entry) => ({ key: entry.id, at: entry.startsAt, entry, label: "", until: entry.endsAt })),
    ...breaks.map((b) => ({ key: b.key, at: nairobiTime(date, clockOf(b.from)), entry: null, label: b.label, until: nairobiTime(date, clockOf(Math.min(b.to, 1439))) })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <StaffPage>
      {header}
      {current && (
        <section className="flex flex-wrap items-end justify-between gap-4 rounded-(--radius-panel) bg-ground p-5 text-on-ground md:p-6" aria-label="In your chair">
          <div className="min-w-0">
            <p className="text-[0.9375rem] text-on-ground-2">In your chair until {formatTime(current.endsAt)}</p>
            <p className="mt-1 font-display text-2xl font-bold tracking-[-0.02em]">{current.booking.customer.name}</p>
            <p className="text-on-ground">{current.booking.services.map((s) => s.name).join(", ")}</p>
            {current.booking.notes && <p className="mt-2 text-[0.9375rem] text-on-ground-2">{current.booking.notes}</p>}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to={`/admin/bookings/${current.booking.id}`}
              className="inline-flex min-h-11 items-center rounded-(--radius-md) bg-white px-5 font-semibold text-[#2b1d27] hover:bg-[#f5e9f0]"
            >
              See details
            </Link>
            {next && (
              <button
                type="button"
                aria-label={`Running late for ${next.booking.customer.name}`}
                onClick={() => setTellingLate(true)}
                className="inline-flex min-h-11 items-center rounded-(--radius-md) border border-on-ground-2/50 px-5 font-semibold text-on-ground hover:bg-ground-2"
              >
                Running late
              </button>
            )}
          </div>
        </section>
      )}

      {next && !current && (
        <Button variant="secondary" className="self-start" onClick={() => setTellingLate(true)}>Running late for {next.booking.customer.name}?</Button>
      )}
      {next && tellingLate && (
        <RunningLateSheet booking={{ id: next.booking.id, appointmentAt: next.startsAt, customer: next.booking.customer }} onClose={() => setTellingLate(false)} />
      )}

      <Panel title="Your day" action={<span className="text-[0.9375rem] text-ink-2">{plural(bookings.length, "booking")}</span>}>
        {rows.length === 0 ? (
          <p className="border-t border-line pt-4 text-[0.9375rem] text-ink-2">{me.hours ? "No bookings yet today." : "You're not working today."}</p>
        ) : (
          <ul>
            {rows.map((row) =>
              row.entry ? (
                <li key={row.key} className="border-t border-line">
                  <Link to={`/admin/bookings/${row.entry.booking.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 hover:bg-paper sm:flex-nowrap">
                    <span className="w-19 shrink-0 font-semibold tabular-nums">{formatTime(row.at)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{row.entry.booking.customer.name}</span>
                      <span className="block truncate text-[0.9375rem] text-ink-2">{row.entry.booking.services.map((s) => s.name).join(", ")}</span>
                    </span>
                    <span className="flex w-full flex-wrap gap-1.5 sm:w-auto">
                      <Badge kind="booking" status={badgeStatuses(row.entry.booking).booking} />
                      <Badge kind="payment" status={badgeStatuses(row.entry.booking).payment} />
                    </span>
                  </Link>
                </li>
              ) : (
                <li key={row.key} className="flex items-center gap-4 border-t border-line py-3.5 text-ink-2">
                  <span className="w-19 shrink-0 font-semibold tabular-nums">{formatTime(row.at)}</span>
                  {row.label}, until {formatTime(row.until)}
                </li>
              ),
            )}
          </ul>
        )}
      </Panel>
    </StaffPage>
  );
}
