import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Checkbox } from "@/components/ui/Checkbox";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { RadioCards } from "@/components/ui/RadioCards";
import { TextButton } from "@/components/ui/TextButton";
import { useAddTimeOff, useLeave, useRemoveTimeOff } from "@/hooks/useTechnicians";
import { useUiStore } from "@/store/ui.store";
import { apiErrorMessage } from "@/lib/apiError";
import type { Technician, TimeOffType } from "@/lib/schemas";
import { addDays, nairobiDay, nairobiTime } from "@/lib/time";
import { TIME_OFF_NAMES, formatPeriod } from "@/lib/timeOff";
import { TimeOffRequests } from "./TimeOffRequests";

export function TimeOff({ technician }: { technician: Technician }) {
  const [adding, setAdding] = useState(false);
  const remove = useRemoveTimeOff(technician.id);
  const showToast = useUiStore((s) => s.showToast);
  const year = Number(nairobiDay().slice(0, 4));
  const { data: leave } = useLeave(technician.id, year);
  return (
    <Panel title="Time off" action={<TextButton onClick={() => setAdding(true)}>Add</TextButton>} flush>
      <TimeOffRequests technician={technician} />
      {technician.timeOff.length === 0 ? (
        <p className="mt-2 text-[0.9375rem] text-ink-2">Nothing planned.</p>
      ) : (
        <ul className="mt-1.5">
          {technician.timeOff.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5">
              <span>
                <span className="block font-semibold">{formatPeriod(entry)}</span>
                <span className="block text-[0.9375rem] text-ink-2">{[entry.type && TIME_OFF_NAMES[entry.type], entry.note].filter(Boolean).join(". ")}</span>
              </span>
              <TextButton
                aria-label={`Remove time off, ${formatPeriod(entry)}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(entry.id, { onError: (e) => showToast({ type: "error", message: apiErrorMessage(e, "Couldn't remove it. Try again.") }) })}
              >
                Remove
              </TextButton>
            </li>
          ))}
        </ul>
      )}
      {leave && <PanelRow label={`Leave left in ${year}`}><strong>{leave.left} of {leave.allowance} days</strong></PanelRow>}
      {adding && <AddTimeOff technician={technician} onClose={() => setAdding(false)} />}
    </Panel>
  );
}

interface Period {
  first: string;
  last: string;
  allDay: boolean;
  from: string;
  until: string;
}

/** The whole period as two instants. All day runs to midnight after the last day. */
function toPeriod({ first, last, allDay, from, until }: Period) {
  return {
    startsAt: nairobiTime(first, allDay ? "00:00" : from),
    endsAt: allDay ? nairobiTime(addDays(last, 1)) : nairobiTime(last, until),
  };
}

const TimeOffSchema = z
  .object({
    type: z.enum(["LEAVE", "SICK", "OTHER"]),
    first: z.string().min(1, "Choose a day"),
    last: z.string().min(1, "Choose a day"),
    allDay: z.boolean(),
    from: z.string().min(1, "Choose a time"),
    until: z.string().min(1, "Choose a time"),
    note: z.string().trim().max(200),
  })
  .refine((v) => toPeriod(v).endsAt > toPeriod(v).startsAt, { path: ["last"], message: "It must end after it starts" });
type TimeOffFields = z.infer<typeof TimeOffSchema>;

function AddTimeOff({ technician, onClose }: { technician: Technician; onClose: () => void }) {
  const tomorrow = addDays(nairobiDay(), 1);
  const add = useAddTimeOff(technician.id);
  const { register, handleSubmit, setValue, setError, watch, formState: { errors } } = useForm<TimeOffFields>({
    resolver: zodResolver(TimeOffSchema),
    defaultValues: { type: "LEAVE", first: tomorrow, last: tomorrow, allDay: true, from: "14:00", until: "19:00", note: "" },
  });
  const { type, first, last, allDay } = watch();

  const onSubmit = ({ note, type: kind, ...period }: TimeOffFields) =>
    add.mutate(
      { ...toPeriod(period), type: kind, note: note || undefined },
      { onSuccess: onClose, onError: (e) => setError("root", { message: apiErrorMessage(e, "Couldn't save the time off. Try again.") }) },
    );

  return (
    <BottomSheet open title={`Time off for ${technician.name}`} onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="flex flex-col gap-4" noValidate>
        <RadioCards<TimeOffType>
          label="What is it for?"
          className="grid-cols-3"
          options={(Object.keys(TIME_OFF_NAMES) as TimeOffType[]).map((value) => ({ value, label: TIME_OFF_NAMES[value] }))}
          value={type}
          onChange={(next) => setValue("type", next)}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="First day"
            type="date"
            min={nairobiDay()}
            error={errors.first?.message}
            {...register("first", {
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                if (last < e.target.value) setValue("last", e.target.value);
              },
            })}
          />
          <Input label="Last day" type="date" min={first} error={errors.last?.message} {...register("last")} />
        </div>
        <Checkbox checked={allDay} onChange={(on) => setValue("allDay", on)}>All day</Checkbox>
        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <Input label="From" type="time" error={errors.from?.message} {...register("from")} />
            <Input label="Until" type="time" error={errors.until?.message} {...register("until")} />
          </div>
        )}
        <Input label="Note (optional)" maxLength={200} {...register("note")} />
        {errors.root && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-[0.9375rem] text-error">{errors.root.message}</p>}
        <div className="grid grid-cols-2 gap-2.5">
          <Button type="submit" loading={add.isPending}>Save</Button>
          <Button variant="secondary" fullWidth type="button" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </BottomSheet>
  );
}
