import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { FilterChips } from "@/components/ui/FilterChips";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { TextArea } from "@/components/ui/TextArea";
import { DaySwitcher } from "@/components/booking/DaySwitcher";
import { ServicePicker } from "@/components/booking/ServicePicker";
import { TimePicker } from "@/components/booking/TimePicker";
import { useAvailableSlots, useServices } from "@/hooks/useServices";
import { useTechnicians } from "@/hooks/useTechnicians";
import { useOnline } from "@/hooks/useOnline";
import { useUiStore } from "@/store/ui.store";
import { apiErrorMessage } from "@/lib/apiError";
import { formatDateShort, formatDuration, formatKes, formatTime } from "@/lib/format";
import { toKenyanPhone } from "@/lib/phone";
import { totals, whoCanDo } from "@/lib/services";
import { nairobiDay } from "@/lib/time";
import { useCustomer } from "@/hooks/useCustomers";
import { ClientPicker, EMPTY_CLIENT, type ClientChoice } from "./components/ClientPicker";
import { useCreateBooking } from "@/hooks/useBookings";

const ANYONE = "anyone";

/** Staff book for a client. `?client=` and `?date=` fill in what is already known. */
export function CreateBookingPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);

  const knownClientId = params.get("client");
  const { data: knownClient } = useCustomer(knownClientId ?? "");
  const [choice, setChoice] = useState<ClientChoice | null>(null);
  const client: ClientChoice = choice ?? (knownClient ? { ...EMPTY_CLIENT, existing: knownClient } : EMPTY_CLIENT);

  const today = nairobiDay();
  const wantedDay = params.get("date") ?? today;
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [technicianId, setTechnicianId] = useState(ANYONE);
  const [day, setDay] = useState(/^\d{4}-\d\d-\d\d$/.test(wantedDay) && wantedDay > today ? wantedDay : today);
  const [time, setTime] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const services = useServices();
  const { data: team = [] } = useTechnicians();
  const able = whoCanDo(team, serviceIds);
  const technician = able.find((t) => t.id === technicianId);
  const slots = useAvailableSlots({ serviceIds, date: day, technicianId: technician?.id });
  const create = useCreateBooking();

  const chosen = (services.data ?? []).filter((s) => serviceIds.includes(s.id));
  const sum = totals(chosen);
  const newPhone = toKenyanPhone(client.phone);
  const clientReady = Boolean(client.existing) || (client.name.trim().length >= 2 && newPhone !== null);
  const missing = !clientReady ? "Choose a client" : chosen.length === 0 ? "Choose a service" : !time ? "Choose a time" : null;

  const toggleService = (id: string) => {
    setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setTime(null);
  };

  const onSave = () => {
    if (missing || !time) return;
    create.mutate(
      {
        ...(client.existing
          ? { customerId: client.existing.id }
          : { newCustomer: { name: client.name.trim(), phone: newPhone ?? "", email: client.email.trim() || undefined } }),
        serviceIds,
        appointmentAt: time,
        technicianId: technician?.id,
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: (booking) => {
          showToast({ type: "success", message: "Booking saved." });
          navigate(`/admin/bookings/${booking.id}`, { replace: true });
        },
        onError: (error) => {
          void slots.refetch();
          showToast({ type: "error", message: apiErrorMessage(error, "Couldn't save the booking. Check your connection and try again.") });
        },
      },
    );
  };

  return (
    <StaffPage>
      <PageHeader title="New booking" backTo="/admin/bookings" backLabel="Back to bookings" />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          <ClientPicker value={client} onChange={setChoice} />

          <Panel title="Services">
            {services.isError ? (
              <ErrorState heading="Couldn't load services" message="Check your connection and try again." onRetry={() => void services.refetch()} />
            ) : services.isLoading ? (
              <Skeleton height={180} />
            ) : (
              <ServicePicker services={services.data ?? []} selected={serviceIds} onToggle={toggleService} />
            )}
          </Panel>

          {serviceIds.length > 0 && (
            <Panel title="Technician and time">
              {able.length === 0 ? (
                <p className="text-[0.9375rem] text-ink-2">
                  Nobody does all of these services. Take one off, or make two bookings.
                </p>
              ) : (
                <>
                  <FilterChips
                    label="Technician"
                    className="mb-4"
                    options={[{ value: ANYONE, label: "Anyone free" }, ...able.map((t) => ({ value: t.id, label: t.name }))]}
                    value={technician?.id ?? ANYONE}
                    onChange={(next) => {
                      setTechnicianId(next);
                      setTime(null);
                    }}
                  />
                  <DaySwitcher
                    day={day}
                    onChange={(next) => {
                      setDay(next);
                      setTime(null);
                    }}
                  />
                  <div className="mt-4">
                    <TimePicker slots={slots.data} loading={slots.isLoading} value={time} onChange={(slot) => setTime(slot.appointmentAt)} />
                  </div>
                  <p className="mt-4 text-sm text-ink-2">Only times long enough for {formatDuration(sum.minutes)} and clean-up are shown.</p>
                </>
              )}
            </Panel>
          )}

          <Panel>
            <TextArea label="Note for this visit (optional)" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Panel>
        </div>

        <Panel title="This booking" className="lg:sticky lg:top-5">
          <PanelRow label="Client">{client.existing?.name ?? (client.name.trim() || "Not chosen yet")}</PanelRow>
          <PanelRow label="Services">{chosen.map((s) => s.name).join(", ") || "Not chosen yet"}</PanelRow>
          <PanelRow label="When">{time ? `${formatDateShort(time)}, ${formatTime(time)}` : "Not chosen yet"}</PanelRow>
          <PanelRow label="With">{technician?.name ?? "Anyone free"}</PanelRow>
          <PanelRow label="Total" strong>{formatKes(sum.priceKes)}</PanelRow>
          <Button className="mt-3" disabled={missing !== null || !isOnline} loading={create.isPending} onClick={onSave}>
            {missing ?? "Save booking"}
          </Button>
        </Panel>
      </div>
    </StaffPage>
  );
}
