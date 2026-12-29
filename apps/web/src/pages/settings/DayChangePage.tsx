import { useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import { Panel } from "@/components/ui/Panel";
import { RadioCards } from "@/components/ui/RadioCards";
import { TextLink } from "@/components/ui/TextButton";
import { useClearDay, useMarkSick, useSetDay, useTechnician } from "@/hooks/useTechnicians";
import { useOnline } from "@/hooks/useOnline";
import { apiErrorMessage } from "@/lib/apiError";
import { formatClock, formatDateShort, formatTime, plural } from "@/lib/format";
import type { Technician } from "@/lib/schemas";
import { nairobiDay, nairobiTime, weekdayOf } from "@/lib/time";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";
import { affectedBookings, type AffectedBooking } from "./components/AffectedBookings";

type Kind = "hours" | "off" | "sick";

/** One date that differs from a technician's normal week. Owner only. */
export function DayChangePage() {
  const { id = "" } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  const { data: technician, error, isFetchedAfterMount, refetch } = useTechnician(isOwner ? id : undefined);
  if (!isOwner) return <Navigate to="/admin/settings" replace />;
  const date = params.get("date") ?? nairobiDay();
  const backTo = `/admin/settings/technicians/${id}`;
  return (
    <StaffPage>
      <PageHeader title="Change one day" backTo={backTo} backLabel="Back to the technician" />
      {error ? (
        <ErrorState heading="Couldn't open this page" message={apiErrorMessage(error, "Check your connection and try again.")} onRetry={() => void refetch()} />
      ) : !technician || !isFetchedAfterMount ? (
        <Skeleton height={360} />
      ) : (
        // Another date is another form.
        <DayForm key={date} technician={technician} date={date} backTo={backTo} onDate={(next) => next && setParams({ date: next }, { replace: true })} />
      )}
    </StaffPage>
  );
}

interface DayFormProps {
  technician: Technician;
  date: string;
  backTo: string;
  onDate: (date: string) => void;
}

function DayForm({ technician, date, backTo, onDate }: DayFormProps) {
  const navigate = useNavigate();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const { name } = technician;
  const usual = technician.workingHours.find((h) => h.dayOfWeek === weekdayOf(date));
  const changed = technician.dayChanges.find((c) => c.date === date);
  const start = changed?.isWorking ? changed : usual;

  const [kind, setKind] = useState<Kind>(changed && !changed.isWorking ? "off" : "hours");
  const [hours, setHours] = useState({
    startTime: start?.startTime ?? "08:00",
    endTime: start?.endTime ?? "17:00",
    breakStart: start?.breakStart ?? "",
    breakEnd: start?.breakEnd ?? "",
  });
  const [affected, setAffected] = useState<AffectedBooking[] | null>(null);
  const [affectedBy, setAffectedBy] = useState<"save" | "clear">("save");
  const [problem, setProblem] = useState<string | null>(null);
  const setDay = useSetDay(technician.id);
  const clearDay = useClearDay(technician.id);
  const markSick = useMarkSick(technician.id);
  const saving = setDay.isPending || clearDay.isPending || markSick.isPending;

  const field = (label: string, key: keyof typeof hours) => (
    <Input
      label={label}
      type="time"
      value={hours[key]}
      onChange={(e) => {
        setHours({ ...hours, [key]: e.target.value });
        setAffected(null);
        setProblem(null);
      }}
    />
  );

  const onError = (by: "save" | "clear") => (error: unknown) => {
    const bookings = affectedBookings(error);
    setAffected(bookings);
    setAffectedBy(by);
    setProblem(bookings ? null : apiErrorMessage(error, "Couldn't save this day. Try again."));
  };
  const done = (message: string) => () => {
    showToast({ type: "success", message });
    navigate(backTo);
  };

  const onSave = () => {
    setProblem(null);
    if (kind === "sick") {
      markSick.mutate(date, { onSuccess: () => navigate(`/admin/technicians/${technician.id}/cover?date=${date}&sick=1`), onError: onError("save") });
      return;
    }
    const isWorking = kind === "hours";
    if (isWorking && (!hours.startTime || hours.endTime <= hours.startTime)) return setProblem("The day must end after it starts.");
    if (isWorking && Boolean(hours.breakStart) !== Boolean(hours.breakEnd)) return setProblem("Give both the start and the end of the break, or leave both empty.");
    if (isWorking && hours.breakStart && (hours.breakEnd <= hours.breakStart || hours.breakStart < hours.startTime || hours.breakEnd > hours.endTime)) {
      return setProblem("The break must be inside the working hours.");
    }
    setDay.mutate(
      {
        date,
        isWorking,
        ...(isWorking ? { startTime: hours.startTime, endTime: hours.endTime, breakStart: hours.breakStart || null, breakEnd: hours.breakEnd || null } : {}),
        confirm: affected !== null && affectedBy === "save",
      },
      { onSuccess: done(`${name}'s day is saved.`), onError: onError("save") },
    );
  };

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <Panel title={name}>
        <div className="flex flex-col gap-4">
          <Input label="Date" type="date" min={nairobiDay()} value={date} onChange={(e) => onDate(e.target.value)} />
          <RadioCards<Kind>
            label="What changes?"
            value={kind}
            onChange={(next) => {
              setKind(next);
              setAffected(null);
              setProblem(null);
            }}
            options={[
              { value: "hours", label: "Different hours", hint: "On a day off, this adds an extra day" },
              { value: "off", label: "Not working", hint: `Clients can't book ${name}` },
              { value: "sick", label: "Off sick", hint: "Then choose who takes the bookings" },
            ]}
          />
          {changed && !changed.isWorking && (
            <TextLink to={`/admin/technicians/${technician.id}/cover?date=${date}`} className="self-start">See who can take the bookings</TextLink>
          )}
        </div>
      </Panel>

      {kind === "hours" && (
        <Panel title="Hours that day">
          <div className="grid grid-cols-2 gap-3">
            {field("Starts", "startTime")}
            {field("Ends", "endTime")}
            {field("Break starts", "breakStart")}
            {field("Break ends", "breakEnd")}
          </div>
          <p className="mt-3 text-[0.9375rem] text-ink-2">
            {usual?.isWorking ? `Usual hours: ${formatClock(usual.startTime)} to ${formatClock(usual.endTime)}.` : `${name} doesn't usually work on this day.`}
          </p>
        </Panel>
      )}

      {affected && (
        <div role="alert" className="rounded-(--radius-lg) bg-warning-bg p-5">
          <p className="font-semibold text-warning">
            {affected.length === 1 ? "1 booking doesn't" : `${plural(affected.length, "booking")} don't`} fit this change.
          </p>
          <p className="mt-1">Nothing is rescheduled by itself. Reschedule these first, or save again to leave them as they are.</p>
          <ul className="mt-2">
            {affected.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-warning/20 py-2.5">
                <span>{b.customerName}, {formatDateShort(b.appointmentAt)}, {formatTime(b.appointmentAt)}</span>
                <Button variant="secondary" onClick={() => navigate(`/admin/bookings/${b.id}/reschedule`)}>Reschedule it</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {problem && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-error">{problem}</p>}

      <Button loading={saving} disabled={!isOnline} onClick={onSave}>
        {kind === "sick" ? `${name} is off sick on ${formatDateShort(nairobiTime(date, "12:00"))}` : affected && affectedBy === "save" ? "Save anyway" : "Save this day"}
      </Button>
      {changed && (
        <Button
          variant="secondary"
          fullWidth
          disabled={saving || !isOnline}
          onClick={() =>
            clearDay.mutate(
              { date, confirm: affected !== null && affectedBy === "clear" },
              { onSuccess: done(`${name} is back to the usual hours.`), onError: onError("clear") },
            )
          }
        >
          {affected && affectedBy === "clear" ? "Go back to usual hours anyway" : "Go back to usual hours"}
        </Button>
      )}
    </div>
  );
}
