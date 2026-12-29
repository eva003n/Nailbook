import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Navigate } from "react-router-dom";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import { Panel } from "@/components/ui/Panel";
import { RadioCards } from "@/components/ui/RadioCards";
import { TextButton } from "@/components/ui/TextButton";
import { useAnswerTimeOff, useAskTimeOff, useLeave, useTechnicians, useTimeOffRequests } from "@/hooks/useTechnicians";
import { useOnline } from "@/hooks/useOnline";
import { apiErrorMessage } from "@/lib/apiError";
import type { TimeOffRequest, TimeOffType } from "@/lib/schemas";
import { plural } from "@/lib/format";
import { addDays, nairobiDay, nairobiTime } from "@/lib/time";
import { TIME_OFF_NAMES, formatPeriod } from "@/lib/timeOff";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";

/** For technicians. The owner adds time off in Settings instead. */
export function AskTimeOffPage() {
  const user = useAuthStore((s) => s.user);
  const { data: team } = useTechnicians();
  if (user?.role !== "STAFF") return <Navigate to="/admin/dashboard" replace />;
  const me = team?.find((t) => t.userId === user.id);
  return (
    <StaffPage>
      <PageHeader title="Ask for time off" backTo="/admin/dashboard" backLabel="Back to my day" />
      {team && !me ? (
        <Panel>
          <p>Your login isn't linked to a technician. Ask the owner to choose your login in Settings, under Team.</p>
        </Panel>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <NewRequest />
          <div className="flex min-w-0 flex-col gap-5">
            <YourLeave technicianId={me?.id} />
            <YourRequests />
          </div>
        </div>
      )}
    </StaffPage>
  );
}

const RequestSchema = z
  .object({
    type: z.enum(["LEAVE", "SICK", "OTHER"]),
    first: z.string().min(1, "Choose a day"),
    from: z.string(),
    last: z.string().min(1, "Choose a day"),
    until: z.string(),
    note: z.string().trim().max(200),
  })
  .refine((v) => toPeriod(v).endsAt > toPeriod(v).startsAt, { path: ["last"], message: "It must end after it starts" });
type RequestFields = z.infer<typeof RequestSchema>;

/** Empty times mean whole days. */
function toPeriod({ first, from, last, until }: { first: string; from: string; last: string; until: string }) {
  return { startsAt: nairobiTime(first, from || "00:00"), endsAt: until ? nairobiTime(last, until) : nairobiTime(addDays(last || first, 1)) };
}

const TYPES: { value: TimeOffType; label: string }[] = [
  { value: "LEAVE", label: TIME_OFF_NAMES.LEAVE },
  { value: "SICK", label: TIME_OFF_NAMES.SICK },
  { value: "OTHER", label: TIME_OFF_NAMES.OTHER },
];

function NewRequest() {
  const tomorrow = addDays(nairobiDay(), 1);
  const empty: RequestFields = { type: "LEAVE", first: tomorrow, from: "", last: tomorrow, until: "", note: "" };
  const ask = useAskTimeOff();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const { register, handleSubmit, setValue, setError, reset, watch, formState: { errors } } = useForm<RequestFields>({
    resolver: zodResolver(RequestSchema),
    defaultValues: empty,
  });
  const { type, first, last } = watch();

  const onSubmit = ({ type: kind, note, ...period }: RequestFields) =>
    ask.mutate(
      { ...toPeriod(period), type: kind, note: note || undefined },
      {
        onSuccess: () => {
          reset(empty);
          showToast({ type: "success", message: "Sent. You'll see the answer on this page." });
        },
        onError: (e) => setError("root", { message: apiErrorMessage(e, "Couldn't send it. Try again.") }),
      },
    );

  return (
    <Panel title="New request">
      <form noValidate className="flex flex-col gap-4" onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
        <RadioCards label="What is it for?" className="grid-cols-2 sm:grid-cols-3" options={TYPES} value={type} onChange={(next) => setValue("type", next)} />
        <div className="grid grid-cols-2 items-start gap-3">
          <Input
            label="From"
            type="date"
            min={nairobiDay()}
            error={errors.first?.message}
            {...register("first", {
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                if (last < e.target.value) setValue("last", e.target.value);
              },
            })}
          />
          <Input label="Start time" type="time" {...register("from")} />
          <Input label="Until" type="date" min={first} error={errors.last?.message} {...register("last")} />
          <Input label="End time" type="time" {...register("until")} />
        </div>
        <p className="-mt-2 text-sm text-ink-2">Leave the times empty for whole days.</p>
        <div>
          <Input label="Note (optional)" maxLength={200} {...register("note")} />
          <p className="mt-1.5 text-sm text-ink-2">Only you and the owner can see this.</p>
        </div>
        {errors.root && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-error">{errors.root.message}</p>}
        <Button type="submit" loading={ask.isPending} disabled={!isOnline}>Send to the owner</Button>
      </form>
    </Panel>
  );
}

function YourLeave({ technicianId }: { technicianId: string | undefined }) {
  const year = Number(nairobiDay().slice(0, 4));
  const { data, error } = useLeave(technicianId, year);
  if (error) return null; // the request still works without it
  return (
    <Panel title={`Your leave in ${year}`}>
      {data ? (
        <>
          <p className="font-display text-2xl font-bold">{plural(data.left, "day")} left</p>
          <p className="text-[0.9375rem] text-ink-2">{data.taken} of {data.allowance} used or approved</p>
        </>
      ) : (
        <Skeleton height={52} />
      )}
    </Panel>
  );
}

const ANSWERS: Record<TimeOffRequest["status"], { label: string; tone: "warning" | "success" | "error" | "neutral" }> = {
  WAITING: { label: "Waiting", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  REFUSED: { label: "Not approved", tone: "error" },
  WITHDRAWN: { label: "Withdrawn", tone: "neutral" },
};

function YourRequests() {
  const { data, error, refetch } = useTimeOffRequests();
  const answer = useAnswerTimeOff();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  return (
    <Panel title="Your requests">
      {error ? (
        <ErrorState heading="Couldn't load your requests" message="Check your connection and try again." onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton height={120} />
      ) : data.length === 0 ? (
        <p className="text-[0.9375rem] text-ink-2">Nothing yet.</p>
      ) : (
        <ul>
          {data.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 border-t border-line py-3">
              <span className="min-w-0">
                <span className="block font-semibold">{formatPeriod(r)}</span>
                <span className="block text-[0.9375rem] text-ink-2">{r.answer ? `Owner: “${r.answer}”` : TIME_OFF_NAMES[r.type]}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <Badge variant={ANSWERS[r.status].tone}>{ANSWERS[r.status].label}</Badge>
                {r.status === "WAITING" && (
                  <TextButton
                    aria-label={`Withdraw the request for ${formatPeriod(r)}`}
                    disabled={!isOnline || answer.isPending}
                    onClick={() =>
                      answer.mutate(
                        { id: r.id, action: "withdraw" },
                        { onError: (e) => showToast({ type: "error", message: apiErrorMessage(e, "Couldn't withdraw it. Try again.") }) },
                      )
                    }
                  >
                    Withdraw
                  </TextButton>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
