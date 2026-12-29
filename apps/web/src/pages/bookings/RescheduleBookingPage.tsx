import { useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { FilterChips } from "@/components/ui/FilterChips";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { DaySwitcher } from "@/components/booking/DaySwitcher";
import { TimePicker } from "@/components/booking/TimePicker";
import { useAvailableSlots } from "@/hooks/useServices";
import { useTechnicians } from "@/hooks/useTechnicians";
import { useOnline } from "@/hooks/useOnline";
import { useUiStore } from "@/store/ui.store";
import { apiErrorMessage } from "@/lib/apiError";
import { firstName, formatDateShort, formatDuration, formatTime } from "@/lib/format";
import { bookingServiceLabel, bookingTechnician } from "@/lib/serviceCategory";
import { isOpen } from "@/lib/status";
import { nairobiDay } from "@/lib/time";
import type { Booking } from "@/lib/schemas";
import { useBooking, useRescheduleBooking } from "@/hooks/useBookings";
import { clientTold } from "@/lib/messages";

/** Reschedule to another time, or give the visit to another technician. */
export function RescheduleBookingPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { data: booking, isLoading, error, refetch } = useBooking(id);
  if (booking && (!isOpen(booking.status) || booking.limited)) return <Navigate to={`/admin/bookings/${id}`} replace />;
  if (booking) return <RescheduleBooking booking={booking} />;
  return (
    <StaffPage>
      <PageHeader title="Reschedule booking" backTo={`/admin/bookings/${id}`} backLabel="Back to the booking" />
      {isLoading ? <Skeleton height={320} /> : <ErrorState heading="Couldn't open this booking" message={apiErrorMessage(error, "Check your connection and try again.")} onRetry={() => void refetch()} />}
    </StaffPage>
  );
}

function RescheduleBooking({ booking }: { booking: Booking }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const changingTechnician = params.get("change") === "technician";
  const today = nairobiDay();
  const bookedDay = nairobiDay(booking.appointmentAt);
  const current = bookingTechnician(booking);
  const serviceIds = (booking.services ?? []).map((s) => s.service.id);

  const [day, setDay] = useState(bookedDay < today ? today : bookedDay);
  const [technicianId, setTechnicianId] = useState(changingTechnician ? "" : (current?.id ?? ""));
  const [time, setTime] = useState<string | null>(null);

  const { data: team } = useTechnicians();
  const able = (team ?? []).filter((t) => serviceIds.every((s) => t.serviceIds.includes(s)));
  const choices = changingTechnician ? able.filter((t) => t.id !== current?.id) : able;
  const technician = able.find((t) => t.id === technicianId);
  const slots = useAvailableSlots({ serviceIds: technician ? serviceIds : [], date: day, technicianId: technician?.id, excludeBookingId: booking.id });
  const reschedule = useRescheduleBooking();

  const action = changingTechnician ? "Change technician" : "Reschedule booking";
  const same = time === booking.appointmentAt && technician?.id === current?.id;
  const summary = (at: string, name?: string) => `${formatDateShort(at)}, ${formatTime(at)}${name ? ` with ${name}` : ""}`;

  const onSave = () => {
    if (!time || !technician) return;
    reschedule.mutate(
      { id: booking.id, appointmentAt: time, technicianId: technician.id },
      {
        onSuccess: () => {
          showToast({ type: "success", message: `${time === booking.appointmentAt ? "Technician changed." : "Booking rescheduled."} ${clientTold(booking.customer)}` });
          navigate(`/admin/bookings/${booking.id}`, { replace: true });
        },
        onError: (error) => {
          setTime(null);
          void slots.refetch();
          showToast({ type: "error", message: apiErrorMessage(error, changingTechnician ? "Couldn't change the technician. Nothing has changed." : "Couldn't reschedule the booking. It is still at the old time.") });
        },
      },
    );
  };

  return (
    <StaffPage>
      <PageHeader title={action} backTo={`/admin/bookings/${booking.id}`} backLabel="Back to the booking" />
      <div className="grid items-start gap-5 lg:grid-cols-[1.45fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="rounded-(--radius-panel) bg-petal p-5">
            <p className="text-ink-2">Booked now</p>
            <p className="font-display text-[1.375rem] font-bold tracking-[-0.02em]">{summary(booking.appointmentAt)}</p>
            <p>
              {bookingServiceLabel(booking)}
              {current ? ` with ${current.name}` : ""}, {formatDuration(booking.durationMinutes)}
            </p>
          </section>
          <Panel>
            <DaySwitcher
              day={day}
              onChange={(next) => {
                setDay(next);
                setTime(null);
              }}
            />
            {choices.length === 0 && team ? (
              <p className="mt-4 text-[0.9375rem] text-ink-2">
                {changingTechnician ? "Nobody else does this service." : "Nobody on the team does this service."} The owner can change that in Settings, under Team.
              </p>
            ) : (
              <FilterChips
                label="Technician"
                className="my-3"
                options={choices.map((t) => ({ value: t.id, label: t.name }))}
                value={technicianId}
                onChange={(next) => {
                  setTechnicianId(next);
                  setTime(null);
                }}
              />
            )}
            {technician ? (
              <>
                <TimePicker
                  slots={slots.data}
                  loading={slots.isLoading}
                  value={time}
                  onChange={(slot) => setTime(slot.appointmentAt)}
                  emptyText={`${technician.name} has no free time this day. Try another day or technician.`}
                />
                <p className="mt-4 text-sm text-ink-2">Only times long enough for {formatDuration(booking.durationMinutes)} and clean-up are shown.</p>
              </>
            ) : (
              choices.length > 0 && <p className="text-[0.9375rem] text-ink-2">Choose who will do the visit to see free times.</p>
            )}
          </Panel>
        </div>

        <Panel title={changingTechnician ? "Change technician?" : `Reschedule ${firstName(booking.customer.name)}'s booking?`} className="lg:sticky lg:top-5">
          <PanelRow label="From">{summary(booking.appointmentAt, current?.name)}</PanelRow>
          <PanelRow label="To"><strong>{time ? summary(time, technician?.name) : "Not chosen yet"}</strong></PanelRow>
          <p className="my-3 text-[0.9375rem] text-ink-2">{clientTold(booking.customer)}{changingTechnician ? "" : " The reminders are rescheduled too."}</p>
          <div className="flex flex-col gap-2.5">
            <Button disabled={!time || same || !isOnline} loading={reschedule.isPending} onClick={onSave}>{action}</Button>
            <Button variant="secondary" fullWidth onClick={() => navigate(`/admin/bookings/${booking.id}`)}>Keep the old time</Button>
          </div>
        </Panel>
      </div>
    </StaffPage>
  );
}
