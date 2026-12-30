import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDuration, formatKes } from "@/lib/format";
import type { PublicService } from "@/lib/schemas";

interface ServicePickerProps {
  services: Pick<PublicService, "id" | "name" | "description" | "priceKes" | "durationMinutes">[];
  selected: string[];
  onToggle: (id: string) => void;
  /** Smaller cards without a tick, for the front desk */
  compact?: boolean;
}

/** Tick one or more services. */
export function ServicePicker({ services, selected, onToggle, compact }: ServicePickerProps) {
  return (
    <ul className={cn("grid sm:grid-cols-2", compact ? "gap-2" : "gap-2.5")}>
      {services.map((s) => {
        const on = selected.includes(s.id);
        return (
          <li key={s.id}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(s.id)}
              className={cn(
                "flex h-full w-full items-center border bg-surface text-left transition-colors",
                compact ? "min-h-14.5 gap-2.5 rounded-(--radius-md) px-3.5 py-2" : "gap-3.5 rounded-(--radius-lg) px-4 py-3.5",
                on ? "border-plum-strong bg-petal ring-1 ring-plum-strong" : "border-border-strong/60 hover:border-border-strong",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{s.name}</span>
                <span className={cn("block text-ink-2", compact ? "text-sm" : "text-[0.9375rem]")}>
                  {compact ? "" : "About "}{formatDuration(s.durationMinutes)}
                </span>
              </span>
              <span className={cn("shrink-0 tabular-nums", !compact && "font-semibold")}>
                {compact ? <><span className="sr-only">KSh </span>{s.priceKes.toLocaleString("en-KE")}</> : formatKes(s.priceKes)}
              </span>
              {!compact && <span
                aria-hidden="true"
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius-sm) border-2",
                  on ? "border-plum-strong bg-plum-strong text-white" : "border-border-strong bg-surface text-transparent",
                )}
              >
                <Check size={18} strokeWidth={3} />
              </span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
