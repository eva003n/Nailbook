import { Panel } from "@/components/ui/Panel";
import { TextLink } from "@/components/ui/TextButton";
import { formatClock, formatDateShort } from "@/lib/format";
import type { DayChange, Technician } from "@/lib/schemas";
import { addDays, nairobiTime, weekdayOf } from "@/lib/time";

const dayLabel = (date: string) => formatDateShort(nairobiTime(date, "12:00"));

function change(day: DayChange, technician: Technician): string {
  if (!day.isWorking) return "Not working";
  const usual = technician.workingHours.find((h) => h.dayOfWeek === weekdayOf(day.date));
  return `${usual?.isWorking ? "" : "Extra day, "}${formatClock(day.startTime)} to ${formatClock(day.endTime)}`;
}

/** Dates that differ from the normal week. */
export function DayChanges({ technician }: { technician: Technician }) {
  const page = `/admin/settings/technicians/${technician.id}/day`;
  return (
    <Panel title="Changes to one day" action={<TextLink to={page} label="Change one day">Add</TextLink>} flush>
      {technician.dayChanges.length === 0 ? (
        <p className="mt-2 text-[0.9375rem] text-ink-2">No changes. {technician.name} follows the working hours above.</p>
      ) : (
        <ul className="mt-1.5">
          {technician.dayChanges.map((day) => (
            <li key={day.date} className="flex items-center justify-between gap-3 border-t border-line py-2.5">
              <span>
                <span className="block font-semibold">{dayLabel(day.date)}</span>
                <span className="block text-[0.9375rem] text-ink-2">{change(day, technician)}</span>
              </span>
              <TextLink to={`${page}?date=${day.date}`} label={`Edit ${dayLabel(day.date)}`}>Edit</TextLink>
            </li>
          ))}
        </ul>
      )}
      {technician.weeksWithoutRest.map((monday) => (
        <p key={monday} className="mt-3 rounded-(--radius-md) bg-warning-bg px-4 py-3 text-[0.9375rem]">
          <strong className="text-warning">No rest day from {dayLabel(monday)} to {dayLabel(addDays(monday, 6))}.</strong> {technician.name} works all seven days.
        </p>
      ))}
    </Panel>
  );
}
