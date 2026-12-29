import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { minutesOfDay } from "@/lib/time";
import type { TimeSlot } from "@/lib/schemas";

const PARTS = [
  { label: "Morning", until: 12 * 60 },
  { label: "Afternoon", until: 17 * 60 },
  { label: "Evening", until: 24 * 60 },
];

interface TimePickerProps {
  slots: TimeSlot[] | undefined;
  value: string | null;
  onChange: (slot: TimeSlot) => void;
  loading?: boolean;
  emptyText?: string;
}

/** Free start times only: the ones that fit the day best, then every other one by part of the day. */
export function TimePicker({ slots = [], value, onChange, loading, emptyText = "No free times this day. Try another day." }: TimePickerProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4" aria-label="Loading times" role="status">
        {Array.from({ length: 8 }, (_, i) => <span key={i} className="h-12 animate-pulse rounded-(--radius-md) bg-petal" />)}
      </div>
    );
  }
  const free = slots.filter((s) => s.available);
  if (free.length === 0) {
    return <p className="rounded-(--radius-md) bg-surface-raised px-4 py-3.5 text-[0.9375rem] text-ink-2">{emptyText}</p>;
  }

  // Suggesting every time would suggest nothing.
  const suggested = free.some((s) => !s.suggested) ? free.filter((s) => s.suggested) : [];
  const rest = suggested.length > 0 ? free.filter((s) => !s.suggested) : free;
  const groups = [
    { label: "Suggested times", note: "All times below are free too. These help us fit everyone in.", slots: suggested },
    ...PARTS.map(({ label, until }, i) => {
      const start = PARTS[i - 1]?.until ?? 0;
      return { label, note: null, slots: rest.filter((s) => minutesOfDay(s.appointmentAt) >= start && minutesOfDay(s.appointmentAt) < until) };
    }),
  ];
  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ label, note, slots: part }) => {
        if (part.length === 0) return null;
        return (
          <div key={label} role="group" aria-label={label}>
            <h3 className={cn("text-[0.9375rem] font-semibold text-ink", !note && "mb-2.5")}>{label}</h3>
            {note && <p className="mb-2.5 text-sm text-ink-2">{note}</p>}
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {part.map((slot) => {
                const on = slot.appointmentAt === value;
                return (
                  <button
                    key={slot.appointmentAt}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onChange(slot)}
                    className={cn(
                      "h-12 rounded-(--radius-md) border text-[0.9375rem] font-semibold transition-colors",
                      on ? "border-plum-strong bg-plum-strong text-white" : "border-border-strong bg-surface text-ink hover:bg-petal",
                    )}
                  >
                    {formatTime(slot.appointmentAt)}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
