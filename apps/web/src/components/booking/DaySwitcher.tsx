import { ChevronLeft, ChevronRight } from "lucide-react";
import Button from "@/components/ui/Button";
import { formatDateShort } from "@/lib/format";
import { addDays, nairobiDay, nairobiTime } from "@/lib/time";

/** Day name with buttons for the day before and after. Never goes into the past. */
export function DaySwitcher({ day, onChange, lastDay }: { day: string; onChange: (day: string) => void; lastDay?: string }) {
  const today = nairobiDay();
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-display text-xl font-semibold tracking-[-0.01em]" aria-live="polite">
        {day === today ? "Today, " : ""}{formatDateShort(nairobiTime(day, "12:00"))}
      </h2>
      <div className="flex gap-2">
        <Button variant="secondary" className="px-3" aria-label="Previous day" disabled={day <= today} onClick={() => onChange(addDays(day, -1))}>
          <ChevronLeft size={20} aria-hidden="true" />
        </Button>
        <Button variant="secondary" className="px-3" aria-label="Next day" disabled={lastDay !== undefined && day >= lastDay} onClick={() => onChange(addDays(day, 1))}>
          <ChevronRight size={20} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
