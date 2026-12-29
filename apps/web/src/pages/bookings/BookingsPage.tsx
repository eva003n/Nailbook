import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CalendarDays, Plus } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import Pagination from "@/components/ui/Pagination";
import Skeleton from "@/components/ui/Skeleton";
import { FilterChips } from "@/components/ui/FilterChips";
import { SearchField } from "@/components/ui/SearchField";
import { useDebounced } from "@/hooks/useDebounced";
import { formatDayName, formatKes, formatTime } from "@/lib/format";
import { bookingBadges } from "@/lib/status";
import { nairobiDay, nairobiTime } from "@/lib/time";
import { bookingServiceLabel, bookingTechnician } from "@/lib/serviceCategory";
import type { Booking, BookingFilters } from "@/lib/schemas";
import { seesAllClients } from "@/lib/roles";
import { useAuthStore } from "@/store/auth.store";
import { useBookings } from "@/hooks/useBookings";

const VIEWS = [
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "waiting", label: "Waiting for approval" },
  { value: "past", label: "Past" },
  { value: "cancelled", label: "Cancelled" },
] as const;
type View = (typeof VIEWS)[number]["value"];

const EMPTY: Record<View, string> = {
  today: "Nothing is booked for today.",
  upcoming: "Nothing is booked ahead.",
  waiting: "Every booking has been answered.",
  past: "Finished appointments will show here.",
  cancelled: "No cancelled bookings or no-shows.",
};

function filtersFor(view: View): BookingFilters {
  const startOfToday = nairobiTime(nairobiDay());
  switch (view) {
    case "today":
      return { date: nairobiDay(), sort: "appointmentAt:asc" };
    case "upcoming":
      return { from: startOfToday, status: "PENDING,APPROVED,RESCHEDULED", sort: "appointmentAt:asc" };
    case "waiting":
      // Nothing to approve until the deposit is paid.
      return { status: "PENDING", awaitingDeposit: false, sort: "appointmentAt:asc" };
    case "past":
      return { to: startOfToday, status: "PENDING,APPROVED,RESCHEDULED,COMPLETED", sort: "appointmentAt:desc" };
    case "cancelled":
      return { status: "CANCELLED,NO_SHOW", sort: "appointmentAt:desc" };
  }
}

function When({ booking, showDay }: { booking: Booking; showDay: boolean }) {
  return (
    <>
      {showDay && <span className="block text-sm font-normal text-ink-2">{formatDayName(booking.appointmentAt)}</span>}
      {formatTime(booking.appointmentAt)}
    </>
  );
}

export function BookingsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((v) => v.value === params.get("view"))?.value ?? "today";
  const isFrontDesk = useAuthStore((s) => seesAllClients(s.user?.role));
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounced(query.trim());

  // A search looks through every booking, whatever list is open.
  const filters = search ? { search, sort: "appointmentAt:desc" } : filtersFor(view);
  const { data, isLoading, error, refetch } = useBookings({ ...filters, page, limit: 20 });
  const bookings = data?.data ?? [];
  const showDay = Boolean(search) || view !== "today";

  return (
    <StaffPage>
      <PageHeader
        title="Bookings"
        subtitle={data?.meta ? `${data.meta.total} ${search ? "found" : view === "today" ? "today" : "in this list"}` : undefined}
        action={
          <Button fullWidth={false} className="hidden md:inline-flex" onClick={() => navigate("/admin/bookings/new")}>
            <Plus size={18} aria-hidden="true" />
            New booking
          </Button>
        }
      />
      <SearchField
        label={isFrontDesk ? "Search by client, phone or reference" : "Search your clients, or any reference"}
        value={query}
        onChange={(value) => {
          setQuery(value);
          setPage(1);
        }}
      />
      {search ? (
        <p className="text-[0.9375rem] text-ink-2">{isFrontDesk ? "Results from all bookings, newest first." : "Names and phone numbers find only your own clients."}</p>
      ) : (
        <FilterChips
          label="Which bookings"
          options={[...VIEWS]}
          value={view}
          onChange={(value) => {
            setPage(1);
            setParams(value === "today" ? {} : { view: value }, { replace: true });
          }}
        />
      )}

      {error ? (
        <ErrorState heading="Couldn't load bookings" message="Check your connection and try again." onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton height={320} />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          heading={search ? "No bookings match" : "No bookings here"}
          description={search ? "Try part of a name, a phone number or a reference." : EMPTY[view]}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3 lg:hidden">
            {bookings.map((b) => (
              <li key={b.id}>
                <Link to={`/admin/bookings/${b.id}`} className="flex flex-col gap-2.5 rounded-(--radius-lg) border border-line bg-surface p-4 hover:bg-paper">
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{b.customer.name}</span>
                      <span className="block text-[0.9375rem] text-ink-2">
                        {bookingServiceLabel(b)}
                        {bookingTechnician(b) ? `, ${bookingTechnician(b)?.name}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right font-semibold tabular-nums"><When booking={b} showDay={showDay} /></span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Badge kind="booking" status={bookingBadges(b).booking} />
                    <Badge kind="payment" status={bookingBadges(b).payment} />
                    <span className="ml-auto text-[0.9375rem] tabular-nums">{formatKes(b.priceKes)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="hidden rounded-(--radius-panel) border border-line bg-surface px-5.5 py-2 lg:block">
            <table className="w-full text-left text-[0.9375rem]">
              <thead className="text-sm text-ink-2">
                <tr>
                  {["Time", "Client", "Service", "Technician", "Booking", "Payment"].map((h) => (
                    <th key={h} scope="col" className="py-3 pr-4 font-medium">{h}</th>
                  ))}
                  <th scope="col" className="py-3 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => navigate(`/admin/bookings/${b.id}`)}
                    className="cursor-pointer border-t border-line hover:bg-paper"
                  >
                    <td className="py-3.5 pr-4 font-semibold whitespace-nowrap tabular-nums"><When booking={b} showDay={showDay} /></td>
                    <td className="py-3.5 pr-4 font-semibold">
                      <Link to={`/admin/bookings/${b.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{b.customer.name}</Link>
                    </td>
                    <td className="py-3.5 pr-4">{bookingServiceLabel(b)}</td>
                    <td className="py-3.5 pr-4">{bookingTechnician(b)?.name ?? "Not set"}</td>
                    <td className="py-3.5 pr-4"><Badge kind="booking" status={bookingBadges(b).booking} /></td>
                    <td className="py-3.5 pr-4"><Badge kind="payment" status={bookingBadges(b).payment} /></td>
                    <td className="py-3.5 text-right whitespace-nowrap tabular-nums">{formatKes(b.priceKes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.meta && <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} />}
        </>
      )}
    </StaffPage>
  );
}
