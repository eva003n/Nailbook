import { useId } from "react";
import { cn } from "@/lib/cn";

interface RadioCardsProps<T extends string> {
  label: string;
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** One choice out of a few, each with room for a line of explanation. */
export function RadioCards<T extends string>({ label, options, value, onChange, className }: RadioCardsProps<T>) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-ink">{label}</legend>
      <div className={cn("grid gap-2", className)}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex min-h-12 cursor-pointer items-center gap-3 rounded-(--radius-md) border px-3.5 py-2.5",
              o.value === value ? "border-plum-strong bg-petal ring-1 ring-plum-strong" : "border-line bg-surface hover:bg-paper",
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              className="h-5 w-5 shrink-0 accent-(--color-plum-strong)"
            />
            <span className="min-w-0">
              <span className="block font-semibold">{o.label}</span>
              {o.hint && <span className="block text-sm text-ink-2">{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
