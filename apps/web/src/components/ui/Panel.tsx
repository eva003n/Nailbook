import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface PanelProps {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Rows bring their own divider, so the title needs no gap under it */
  flush?: boolean;
}

/** White card with a title and an action on the right. */
export function Panel({ title, action, children, className, flush }: PanelProps) {
  return (
    <section className={cn("rounded-(--radius-panel) border border-line bg-surface p-5 md:p-5.5", className)}>
      {(title || action) && (
        <div className={cn("flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-1", !flush && "mb-3")}>
          {title && <h2 className="font-display text-xl font-semibold tracking-[-0.01em] text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Label on the left, value on the right, with a line above. */
export function PanelRow({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line py-3 text-[0.9375rem] first:border-t-0">
      <span className={strong ? "font-semibold text-ink" : "text-ink"}>{label}</span>
      <span className={cn("text-right", strong ? "text-lg font-bold text-ink tabular-nums" : "text-ink")}>{children}</span>
    </div>
  );
}
