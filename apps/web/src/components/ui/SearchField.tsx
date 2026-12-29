import { useId } from "react";
import { Search } from "lucide-react";

/** Search with a visible label. */
export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      <div className="flex h-12 items-center gap-2.5 rounded-(--radius-md) border border-border-strong bg-surface px-3.5 focus-within:border-plum focus-within:ring-1 focus-within:ring-plum">
        <Search size={18} className="shrink-0 text-ink-2" aria-hidden="true" />
        <input
          id={id}
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink focus:outline-none"
        />
      </div>
    </div>
  );
}
