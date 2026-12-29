import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDuration, formatKes } from "@/lib/format";
import type { PublicService } from "@/lib/schemas";

interface ServicePickerProps {
  services: Pick<PublicService, "id" | "name" | "description" | "priceKes" | "durationMinutes">[];
  selected: string[];
  onToggle: (id: string) => void;
}

/** Tick one or more services. */
export function ServicePicker({ services, selected, onToggle }: ServicePickerProps) {
  return (
    <ul className="grid gap-2.5 sm:grid-cols-2">
      {services.map((s) => {
        const on = selected.includes(s.id);
        return (
          <li key={s.id}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(s.id)}
              className={cn(
                "flex h-full w-full items-center gap-3.5 rounded-(--radius-lg) border bg-surface px-4 py-3.5 text-left transition-colors",
                on ? "border-plum-strong bg-petal ring-1 ring-plum-strong" : "border-border-strong/60 hover:border-border-strong",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{s.name}</span>
                <span className="block text-[0.9375rem] text-ink-2">
                  About {formatDuration(s.durationMinutes)}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{formatKes(s.priceKes)}</span>
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius-sm) border-2",
                  on ? "border-plum-strong bg-plum-strong text-white" : "border-border-strong bg-surface text-transparent",
                )}
              >
                <Check size={18} strokeWidth={3} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
