import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import { Checkbox } from "@/components/ui/Checkbox";
import { HoursEditor } from "@/components/HoursEditor";
import { Panel } from "@/components/ui/Panel";
import { useServices } from "@/hooks/useServices";
import { useSaveTechnician, useTechnician } from "@/hooks/useTechnicians";
import { useSalonRules } from "@/hooks/useSalonRules";
import { useTeam } from "@/hooks/useTeam";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";
import { apiErrorMessage } from "@/lib/apiError";
import { hoursProblem, type DayHours } from "@/lib/hours";
import type { Service, Technician, WorkingHours } from "@/lib/schemas";
import { AffectedBookings, affectedBookings, type AffectedBooking } from "./components/AffectedBookings";
import { TechnicianLogin } from "./components/LoginSheets";
import { DayChanges } from "./components/DayChanges";
import { TimeOff } from "./components/TimeOff";

const NEW_WEEK: DayHours[] = Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, start: "08:00", end: "19:00", open: dayOfWeek !== 0 }));

const TechnicianSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a name").max(60),
    userId: z.string(),
    isActive: z.boolean(),
    leaveDays: z.string().trim().refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 366), "Enter a number from 0 to 366, or leave it empty"),
    serviceIds: z.array(z.string()),
    days: z
      .array(z.object({ dayOfWeek: z.number(), start: z.string(), end: z.string(), open: z.boolean() }))
      .superRefine((days, ctx) => {
        const problem = hoursProblem(days);
        if (problem) ctx.addIssue({ code: "custom", message: problem });
      }),
    hasLunch: z.boolean(),
    lunchFrom: z.string(),
    lunchTo: z.string(),
  })
  .refine((v) => !v.hasLunch || (v.lunchFrom !== "" && v.lunchTo > v.lunchFrom), { path: ["lunchTo"], message: "Lunch must end after it starts" });
type TechnicianFields = z.infer<typeof TechnicianSchema>;

/** Add or edit one technician. Owner only. */
export function TechnicianPage() {
  const { id } = useParams<{ id: string }>();
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  const technician = useTechnician(id);
  const services = useServices(true, true);
  const team = useTeam();
  if (!isOwner) return <Navigate to="/admin/settings" replace />;

  const error = technician.error ?? services.error ?? team.error;
  const ready = services.isFetchedAfterMount && (!id || technician.isFetchedAfterMount);
  if (error || !ready || !services.data || !team.data || (id && !technician.data)) {
    return (
      <StaffPage>
        <PageHeader title={id ? "Edit technician" : "Add a technician"} backTo="/admin/settings" backLabel="Back to settings" />
        {error ? (
          <ErrorState
            heading="Couldn't open this page"
            message={apiErrorMessage(error, "Check your connection and try again.")}
            onRetry={() => {
              if (id) void technician.refetch();
              void services.refetch();
              void team.refetch();
            }}
          />
        ) : (
          <Skeleton height={320} />
        )}
      </StaffPage>
    );
  }
  return <TechnicianForm key={id ?? "new"} technician={technician.data} services={services.data} />;
}

/** The one lunch applies to every day it fits into. */
function toWorkingHours({ days, hasLunch, lunchFrom, lunchTo }: TechnicianFields): WorkingHours[] {
  return days.map((d) => {
    const lunchFits = hasLunch && lunchFrom >= d.start && lunchTo <= d.end;
    return {
      dayOfWeek: d.dayOfWeek,
      startTime: d.start,
      endTime: d.end,
      isWorking: d.open,
      breakStart: lunchFits ? lunchFrom : null,
      breakEnd: lunchFits ? lunchTo : null,
    };
  });
}

function TechnicianForm({ technician, services }: { technician: Technician | undefined; services: Service[] }) {
  const navigate = useNavigate();
  const showToast = useUiStore((s) => s.showToast);
  const { data: team = [] } = useTeam();
  const save = useSaveTechnician();
  const { data: rules } = useSalonRules();

  const savedLunch = technician?.workingHours.find((h) => h.breakStart && h.breakEnd);
  const [affected, setAffected] = useState<AffectedBooking[] | null>(null);
  const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<TechnicianFields>({
    resolver: zodResolver(TechnicianSchema),
    defaultValues: {
      name: technician?.name ?? "",
      userId: technician?.userId ?? "",
      isActive: technician?.isActive ?? true,
      leaveDays: technician?.leaveDays == null ? "" : String(technician.leaveDays),
      serviceIds: technician?.serviceIds ?? services.filter((s) => s.isActive).map((s) => s.id),
      days:
        technician?.workingHours.length === 7
          ? technician.workingHours.map((h) => ({ dayOfWeek: h.dayOfWeek, start: h.startTime, end: h.endTime, open: h.isWorking }))
          : NEW_WEEK,
      hasLunch: technician ? Boolean(savedLunch) : true,
      lunchFrom: savedLunch?.breakStart ?? "13:00",
      lunchTo: savedLunch?.breakEnd ?? "14:00",
    },
  });
  const { name, userId, isActive, serviceIds, days, hasLunch } = watch();
  const daysProblem = errors.days?.root?.message ?? errors.days?.message;

  const onSave = (fields: TechnicianFields, confirm = false) =>
    save.mutate(
      {
        id: technician?.id,
        confirm,
        name: fields.name,
        userId: fields.userId || null,
        isActive: fields.isActive,
        leaveDays: fields.leaveDays === "" ? null : Number(fields.leaveDays),
        serviceIds: fields.serviceIds,
        workingHours: toWorkingHours(fields),
      },
      {
        onSuccess: () => {
          showToast({ type: "success", message: "Saved." });
          navigate("/admin/settings");
        },
        onError: (error) => {
          const bookings = affectedBookings(error);
          setAffected(bookings);
          if (!bookings) showToast({ type: "error", message: apiErrorMessage(error, "Couldn't save. Check your connection and try again.") });
        },
      },
    );

  return (
    <StaffPage>
      <PageHeader
        title={technician ? "Edit technician" : "Add a technician"}
        backTo="/admin/settings"
        backLabel="Back to settings"
        action={<Button fullWidth={false} loading={save.isPending} onClick={() => void handleSubmit((f) => onSave(f))()}>Save</Button>}
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel>
            <div className="mb-4 flex items-center gap-4">
              <Avatar name={name || "?"} size="lg" />
              <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">{name || "New technician"}</h2>
            </div>
            <div className="flex flex-col gap-4">
              <Input label="Name shown to clients" maxLength={60} error={errors.name?.message} {...register("name")} />
              <TechnicianLogin technician={technician} team={team} userId={userId} onChange={(id) => setValue("userId", id)} />
              <Input
                label="Leave days a year (optional)"
                inputMode="numeric"
                placeholder={rules ? `${rules.leaveDaysPerYear}, from Booking rules` : undefined}
                error={errors.leaveDays?.message}
                {...register("leaveDays")}
              />
              <Checkbox checked={isActive} onChange={(on) => setValue("isActive", on)}>Takes bookings</Checkbox>
            </div>
          </Panel>
          <Panel title="Working hours">
            <HoursEditor days={days} onChange={(next) => setValue("days", next, { shouldValidate: Boolean(daysProblem) })} closedWord="Off" />
            {daysProblem && <p role="alert" className="py-2 text-[0.9375rem] text-error">{daysProblem}</p>}
            <div className="border-t border-line pt-1">
              <Checkbox checked={hasLunch} onChange={(on) => setValue("hasLunch", on)}>Lunch break, every working day</Checkbox>
              {hasLunch && (
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <Input label="Lunch from" type="time" {...register("lunchFrom")} />
                  <Input label="Lunch to" type="time" error={errors.lunchTo?.message} {...register("lunchTo")} />
                </div>
              )}
            </div>
          </Panel>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title={name ? `Services ${name} does` : "Services"}>
            {services.map((s) => (
              <div key={s.id} className="border-t border-line first:border-t-0">
                <Checkbox
                  checked={serviceIds.includes(s.id)}
                  onChange={(on) => setValue("serviceIds", on ? [...serviceIds, s.id] : serviceIds.filter((x) => x !== s.id))}
                >
                  {s.name}
                </Checkbox>
              </div>
            ))}
          </Panel>
          {technician && <DayChanges technician={technician} />}
          {technician && <TimeOff technician={technician} />}
        </div>
      </div>
      <AffectedBookings bookings={affected} isSaving={save.isPending} onConfirm={() => void handleSubmit((f) => onSave(f, true))()} onCancel={() => setAffected(null)} />
    </StaffPage>
  );
}
