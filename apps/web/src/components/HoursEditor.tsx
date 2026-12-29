import Toggle from "@/components/ui/Toggle";
import { WEEK, dayName, type DayHours } from "@/lib/hours";

const field = "h-11 min-w-0 rounded-(--radius-md) border border-border-strong bg-surface px-2.5 text-[0.9375rem] focus:border-plum focus:outline-none";

/** One row per day: open or not, from and to. */
export function HoursEditor({ days, onChange, closedWord }: { days: DayHours[]; onChange: (days: DayHours[]) => void; closedWord: string }) {
  const edit = (dayOfWeek: number, change: Partial<DayHours>) =>
    onChange(days.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...change } : d)));

  return (
    <ul>
      {WEEK.map((dayOfWeek) => {
        const day = days.find((d) => d.dayOfWeek === dayOfWeek);
        if (!day) return null;
        const name = dayName(dayOfWeek);
        return (
          <li key={dayOfWeek} className="flex min-h-15 flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-2 first:border-t-0">
            <Toggle checked={day.open} onChange={(open) => edit(dayOfWeek, { open })} ariaLabel={name} />
            <span className="w-24 font-semibold">{name}</span>
            {day.open ? (
              <span className="flex items-center gap-2">
                <input type="time" aria-label={`${name}, from`} value={day.start} onChange={(e) => edit(dayOfWeek, { start: e.target.value })} className={field} />
                to
                <input type="time" aria-label={`${name}, to`} value={day.end} onChange={(e) => edit(dayOfWeek, { end: e.target.value })} className={field} />
              </span>
            ) : (
              <span className="text-ink-2">{closedWord}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
