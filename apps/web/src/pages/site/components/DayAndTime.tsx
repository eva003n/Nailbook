import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Button from "@/components/ui/Button";
import { TimePicker } from "@/components/booking/TimePicker";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format";
import { addDays, nairobiDay, nairobiTime } from "@/lib/time";
import type { TimeSlot } from "@/lib/schemas";
import { useFreeTimes, type TimesSource } from "../hooks/usePublic";

const DAYS_SHOWN = 5;
/** Days ahead, until the salon's own number is known */
const LAST_DAY = 30;

interface DayAndTimeProps {
  source: TimesSource;
  value: string | null;
  onChange: (slot: TimeSlot | null) => void;
  lastDay?: number;
}

/** For clients: five days at a time, each marked Free, Full or Closed, then the free times. */
export function DayAndTime({ source, value, onChange, lastDay = LAST_DAY }: DayAndTimeProps) {
  const today = nairobiDay();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string | null>(value ? nairobiDay(value) : null);
  const days = Array.from({ length: Math.min(DAYS_SHOWN, lastDay - offset + 1) }, (_, i) => addDays(today, offset + i));
  const results = useFreeTimes(source, days);

  // Until the client picks a day, open the first one with a free time.
  const firstFree = days.find((_, i) => (results[i]?.data?.availableSlots ?? 0) > 0);
  const day = picked && days.includes(picked) ? picked : firstFree;
  const selected = day ? results[days.indexOf(day)] : undefined;
  const loading = results.some((r) => r.isLoading);
  const failed = results.every((r) => r.isError);

  const turn = (by: number) => {
    setOffset((o) => Math.max(0, Math.min(lastDay, o + by)));
    setPicked(null);
    onChange(null);
  };

  if (failed) {
    return (
      <div role="alert" className="rounded-(--radius-lg) bg-error-bg p-5">
        <p className="font-semibold text-error">We couldn't load the free times.</p>
        <Button variant="secondary" className="mt-3" onClick={() => results.forEach((r) => void r.refetch())}>Try again</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5" role="group" aria-label="Day">
          {days.map((d, i) => {
            const result = results[i];
            const free = (result?.data?.availableSlots ?? 0) > 0;
            const state = result?.isLoading
              ? "…"
              : !result?.data
                ? "Try again"
                : free
                  ? d === today
                    ? "Today"
                    : "Free"
                  : result.data.totalSlots === 0
                    ? "Closed"
                    : "Full";
            const on = d === day;
            const [weekday, date] = formatDateShort(nairobiTime(d, "12:00")).split(" ");
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={`${formatDateShort(nairobiTime(d, "12:00"))}, ${state}`}
                disabled={!result?.isLoading && !result?.isError && !free}
                onClick={() => {
                  if (result?.isError) void result.refetch();
                  setPicked(d);
                  onChange(null);
                }}
                className={cn(
                  "flex flex-col items-center rounded-(--radius-lg) border py-2.5 text-sm transition-colors",
                  on
                    ? "border-plum-strong bg-plum-strong text-white"
                    : "border-border-strong bg-surface hover:bg-petal disabled:border-transparent disabled:bg-surface-raised disabled:text-ink-2",
                )}
              >
                {weekday}
                <span className="font-display text-xl font-bold">{date}</span>
                {state}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex justify-between">
          <Button variant="ghost" fullWidth={false} disabled={offset === 0} onClick={() => turn(-DAYS_SHOWN)}>
            <ChevronLeft size={18} aria-hidden="true" />
            Earlier
          </Button>
          <Button variant="ghost" fullWidth={false} disabled={offset + DAYS_SHOWN > lastDay} onClick={() => turn(DAYS_SHOWN)}>
            Later
            <ChevronRight size={18} aria-hidden="true" />
          </Button>
        </div>
      </div>
      <TimePicker
        slots={selected?.data?.slots}
        loading={day ? selected?.isLoading : loading}
        value={value}
        onChange={onChange}
        emptyText="No free times on these days. Tap Later, or choose “Anyone available”."
      />
    </div>
  );
}
