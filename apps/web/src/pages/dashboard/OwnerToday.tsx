import { Link, useNavigate } from "react-router-dom";
import { CalendarCheck, Plus } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { Panel } from "@/components/ui/Panel";
import { TextLink } from "@/components/ui/TextButton";
import { StatCards } from "@/components/ui/StatCards";
import { ApprovalCard } from "@/pages/dashboard/components/ApprovalCard";
import { useDashboardStats } from "@/hooks/useDashboard";
import { useBookings } from "@/hooks/useBookings";
import { useCalendarDay } from "@/hooks/useTechnicians";
import { useNow } from "@/hooks/useNow";
import { useAuthStore } from "@/store/auth.store";
import { chairsNow, inChair, nextToday } from "@/lib/day";
import { firstName, formatDateShort, formatKes, formatTime, plural } from "@/lib/format";
import { badgeStatuses } from "@/lib/status";
import { minutesOfDay, nairobiDay } from "@/lib/time";

const SHOWN = 6;

function greeting(now: Date): string {
  const hour = minutesOfDay(now) / 60;
  if (hour < 12) return "Good morning";
  return hour < 17 ? "Good afternoon" : "Good evening";
}

/** The whole salon today. The front desk sees it without the money, which the API leaves out for them too. */
export function OwnerToday() {
  const navigate = useNavigate();
  const now = useNow();
  const user = useAuthStore((s) => s.user);
  const stats = useDashboardStats();
  const day = useCalendarDay(nairobiDay(now));
  const pending = useBookings({ status: "PENDING", awaitingDeposit: false, sort: "appointmentAt:asc", limit: 3 });

  const waiting = pending.data?.data ?? [];
  const waitingCount = stats.data?.pendingCount ?? waiting.length;
  const reviewCount = stats.data?.reviewCount ?? 0;
  const refundsDue = stats.data?.refundsDueCount ?? 0;

  const header = (
    <PageHeader
      title={`${greeting(now)}, ${firstName(user?.name ?? "")}`}
      subtitle={`${formatDateShort(now.toISOString())}, ${formatTime(now.toISOString())}`}
      action={
        <Button fullWidth={false} className="hidden md:inline-flex" onClick={() => navigate("/admin/bookings/new")}>
          <Plus size={18} aria-hidden="true" />
          New booking
        </Button>
      }
    />
  );

  if (stats.error || day.error) {
    return (
      <StaffPage>
        {header}
        <ErrorState
          heading="Couldn't load today"
          message="Check your connection and try again."
          onRetry={() => {
            void stats.refetch();
            void day.refetch();
          }}
        />
      </StaffPage>
    );
  }

  const chairs = day.data ? chairsNow(day.data, now) : null;
  const next = day.data ? nextToday(day.data, now) : [];
  const inChairs = (day.data?.technicians ?? []).flatMap((technician) => {
    const entry = inChair(technician, now);
    return entry ? [{ technician, entry }] : [];
  });

  return (
    <StaffPage>
      {header}
      <StatCards
        loading={!stats.data || !chairs}
        items={[
          { label: "Bookings today", value: String(stats.data?.todayBookingsCount ?? 0) },
          { label: "Free chairs now", value: chairs?.total ? `${chairs.free} of ${chairs.total}` : "Closed" },
          ...(user?.role === "OWNER"
            ? [
                { label: "Received today", value: formatKes(stats.data?.todayRevenueKes ?? 0) },
                { label: "Still to collect", value: formatKes(stats.data?.unpaidKes ?? 0) },
              ]
            : []),
        ]}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[1.55fr_1fr]">
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <Panel title="Next appointments" action={<TextLink to="/admin/calendar">Open calendar</TextLink>} flush className="order-3">
            {day.isLoading ? (
              <Skeleton height={180} className="mt-3" />
            ) : next.length === 0 ? (
              <p className="border-t border-line py-5 text-[0.9375rem] text-ink-2">Nothing else booked for today.</p>
            ) : (
              <ul>
                {next.slice(0, SHOWN).map(({ entry, technician }) => (
                  <li key={entry.id} className="border-t border-line">
                    <Link
                      to={`/admin/bookings/${entry.booking.id}`}
                      className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 hover:bg-paper sm:flex-nowrap"
                    >
                      <span className="w-19 shrink-0 font-semibold text-ink tabular-nums">{formatTime(entry.startsAt)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{entry.booking.customer.name}</span>
                        <span className="block truncate text-[0.9375rem] text-ink-2">
                          {entry.booking.services[0]?.name ?? "Nail service"}, {technician.name}
                        </span>
                      </span>
                      <span className="flex w-full flex-wrap gap-1.5 sm:w-auto">
                        <Badge kind="booking" status={badgeStatuses(entry.booking).booking} />
                        <Badge kind="payment" status={badgeStatuses(entry.booking).payment} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {next.length > SHOWN && <p className="border-t border-line pt-3 text-sm text-ink-2">{next.length - SHOWN} more today, in the calendar.</p>}
          </Panel>

          <Panel title="In the chair now" className="order-2">
            {inChairs.length === 0 ? (
              <p className="border-t border-line pt-4 text-[0.9375rem] text-ink-2">Nobody right now.</p>
            ) : (
              <ul>
                {inChairs.map(({ technician, entry }) => (
                  <li key={entry.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{entry.booking.customer.name}</span>
                      <span className="block text-[0.9375rem] text-ink-2">{technician.name}, until {formatTime(entry.endsAt)}</span>
                    </span>
                    <TextLink to={`/admin/bookings/${entry.booking.id}`} label={`Open the booking for ${entry.booking.customer.name}`}>Open</TextLink>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel
          title="Needs attention"
          action={waitingCount > 0 ? <Badge variant="warning">{waitingCount} waiting for approval</Badge> : undefined}
          className="order-1 lg:order-none"
        >
          {waiting.map((booking) => <ApprovalCard key={booking.id} booking={booking} />)}
          {waitingCount > waiting.length && (
            <div className="border-t border-line pt-1">
              <TextLink to="/admin/bookings?view=waiting">See all {waitingCount}</TextLink>
            </div>
          )}
          {refundsDue > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-line py-2.5">
              <span>
                <span className="block font-semibold text-ink">{plural(refundsDue, "refund")} due</span>
                <span className="block text-[0.9375rem] text-ink-2">{formatKes(stats.data?.refundsDueKes ?? 0)} to send back</span>
              </span>
              <TextLink to="/admin/payments" label="See the refunds due">See</TextLink>
            </div>
          )}
          {reviewCount > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-line py-2.5">
              <span>
                <span className="block font-semibold text-ink">{plural(reviewCount, "payment")} to review</span>
                <span className="block text-[0.9375rem] text-ink-2">The amount or timing didn't match the booking</span>
              </span>
              <TextLink to="/admin/payments?view=review">Review</TextLink>
            </div>
          )}
          {!pending.isLoading && waitingCount === 0 && reviewCount === 0 && refundsDue === 0 && (
            <p className="flex items-center gap-2.5 border-t border-line pt-4 text-[0.9375rem] text-ink-2">
              <CalendarCheck size={18} className="text-success" aria-hidden="true" />
              Nothing is waiting for you.
            </p>
          )}
        </Panel>
      </div>
    </StaffPage>
  );
}
