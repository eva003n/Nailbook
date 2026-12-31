import { useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { useClearDay, useCover } from "@/hooks/useTechnicians";
import { useOnline } from "@/hooks/useOnline";
import { useRescheduleBooking } from "@/hooks/useBookings";
import { apiErrorMessage } from "@/lib/apiError";
import { formatDateShort, formatDuration, formatPhone, formatTime, phoneHref, plural } from "@/lib/format";
import { clientTold } from "@/lib/messages";
import { seesAllClients } from "@/lib/roles";
import type { CoverBooking } from "@/lib/schemas";
import { nairobiDay, nairobiTime } from "@/lib/time";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";

/** Someone is off at short notice: give each of their bookings to a colleague, or call the client. */
export function CoverPage() {
  const { id = "" } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const isFrontDesk = useAuthStore((s) => seesAllClients(s.user?.role));
  if (!isFrontDesk) return <Navigate to="/admin/dashboard" replace />;
  return <Cover technicianId={id} date={params.get("date") ?? nairobiDay()} isSick={params.has("sick")} />;
}

function Cover({ technicianId, date, isSick }: { technicianId: string; date: string; isSick: boolean }) {
  const navigate = useNavigate();
  const { isOnline } = useOnline();
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  const showToast = useUiStore((s) => s.showToast);
  const { data, error, refetch } = useCover(technicianId, date);
  const give = useRescheduleBooking();
  const clear = useClearDay(technicianId);
  /** Bookings given away on this visit. The API leaves them out of the list. */
  const [given, setGiven] = useState<{ booking: CoverBooking; to: string }[]>([]);

  const day = formatDateShort(nairobiTime(date, "12:00"));
  if (error || !data) {
    return (
      <StaffPage>
        <PageHeader title="Bookings to cover" subtitle={day} backTo="/admin/calendar" backLabel="Back to the calendar" />
        {error ? (
          <ErrorState heading="Couldn't load the bookings" message={apiErrorMessage(error, "Check your connection and try again.")} onRetry={() => void refetch()} />
        ) : (
          <Skeleton height={320} />
        )}
      </StaffPage>
    );
  }

  const { name } = data.technician;
  const isToday = date === nairobiDay();
  const left = data.bookings.filter((b) => !given.some((g) => g.booking.id === b.id));
  const rows = [...left.map((booking) => ({ booking, to: null as string | null })), ...given].sort((a, b) =>
    a.booking.appointmentAt.localeCompare(b.booking.appointmentAt),
  );

  const onGive = (booking: CoverBooking, to: { id: string; name: string }) =>
    give.mutate(
      { id: booking.id, appointmentAt: booking.appointmentAt, technicianId: to.id },
      {
        onSuccess: () => {
          setGiven((g) => [...g, { booking, to: to.name }]);
          showToast({ type: "success", message: `Given to ${to.name}. ${clientTold(booking.customer)}` });
        },
        onError: (e) => showToast({ type: "error", message: apiErrorMessage(e, `Couldn't give it to ${to.name}. Nothing has changed.`) }),
        // Giving one away changes who is free for the others.
        onSettled: () => void refetch(),
      },
    );

  return (
    <StaffPage>
      <PageHeader title={`${name} is off${isSick ? " sick" : ""}`} subtitle={day} backTo={`/admin/calendar?date=${date}`} backLabel="Back to the calendar" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel
          title={rows.length === 0 ? "No bookings to cover" : `${plural(rows.length, "booking")} to cover`}
          action={rows.length > 0 && <Badge variant={left.length > 0 ? "warning" : "success"}>{left.length > 0 ? `${left.length} left` : "All covered"}</Badge>}
        >
          {rows.length === 0 && <p className="text-[0.9375rem] text-ink-2">{name} has nothing booked {isToday ? "for the rest of today" : "that day"}.</p>}
          <ul>
            {rows.map(({ booking, to }) => (
              <li key={booking.id} className="border-t border-line py-4 first:border-t-0 first:pt-0">
                <p className="font-semibold">{formatTime(booking.appointmentAt)}, {booking.customer.name}</p>
                <p className="text-[0.9375rem] text-ink-2">{booking.services.join(", ")}, {formatDuration(booking.durationMinutes)}</p>
                <p className="text-[0.9375rem] text-ink-2">{booking.customer.phone ? formatPhone(booking.customer.phone) : "No phone number"}</p>
                {to ? (
                  <Badge variant="success" className="mt-2">Given to {to}</Badge>
                ) : (
                  <>
                    {booking.freeTechnicians.length === 0 && <p className="mt-2 font-semibold text-warning">Nobody is free at this time.</p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {booking.freeTechnicians.map((t, i) => (
                        <Button
                          key={t.id}
                          variant={i === 0 ? "primary" : "secondary"}
                          fullWidth={false}
                          disabled={!isOnline || give.isPending}
                          loading={give.isPending && give.variables.id === booking.id && give.variables.technicianId === t.id}
                          onClick={() => onGive(booking, t)}
                        >
                          Give to {t.name}
                        </Button>
                      ))}
                      {booking.freeTechnicians.length === 0 && (
                        <Button fullWidth={false} disabled={!isOnline} onClick={() => navigate(`/admin/bookings/${booking.id}/reschedule`)}>Reschedule</Button>
                      )}
                      {booking.customer.phone && <a href={phoneHref(booking.customer.phone)} aria-label={`Call ${booking.customer.name}`} className="inline-flex min-h-11 items-center rounded-(--radius-md) border border-border-strong px-4.5 text-[0.9375rem] font-semibold hover:bg-petal">
                        Call
                      </a>}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Panel>
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="What happens">
            {[
              [name, "Clients can't book this day any more"],
              ["Same time, new technician", "The client gets an SMS with the new name"],
              ["A new time", "Agree it with the client first, then reschedule"],
            ].map(([what, then]) => (
              <PanelRow key={what} label={<><span className="font-semibold">{what}</span><span className="block text-sm text-ink-2">{then}</span></>}>
                {what === name && (isToday ? "Off today" : "Off")}
              </PanelRow>
            ))}
          </Panel>
          {isOwner && (
            <Panel title="Back after all?">
              <p className="mb-4 text-[0.9375rem] text-ink-2">This opens the day for booking again. Bookings you already gave away stay with the new technician.</p>
              <Button
                variant="secondary"
                disabled={!isOnline}
                loading={clear.isPending}
                onClick={() =>
                  clear.mutate(
                    { date, confirm: true },
                    {
                      onSuccess: () => {
                        showToast({ type: "success", message: `${name} is back in the calendar.` });
                        navigate(`/admin/calendar?date=${date}`);
                      },
                      onError: (e) => showToast({ type: "error", message: apiErrorMessage(e, "Couldn't open the day again. Try again.") }),
                    },
                  )
                }
              >
                {name} is working {isToday ? "today" : "that day"}
              </Button>
            </Panel>
          )}
        </div>
      </div>
    </StaffPage>
  );
}
