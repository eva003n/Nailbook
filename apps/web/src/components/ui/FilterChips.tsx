import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface FilterChipsProps<T extends string> {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** One choice out of a few. Scrolls sideways on a phone. */
export function FilterChips<T extends string>({ label, options, value, onChange, className }: FilterChipsProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn("-mx-5 flex gap-2 overflow-x-auto px-5 py-1 md:mx-0 md:flex-wrap md:px-0", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-11 shrink-0 rounded-(--radius-md) border px-4 text-[0.9375rem] font-semibold transition-colors",
              on ? "border-ground bg-ground text-on-ground" : "border-border-strong bg-surface text-ink hover:bg-petal",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
