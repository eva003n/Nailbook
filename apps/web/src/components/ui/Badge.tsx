/** Status words. The text carries the meaning; the colour only supports it. */
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { bookingStatusDisplay, paymentStatusDisplay, type BadgeTone } from "@/lib/status";

interface BadgeProps {
  variant?: BadgeTone;
  children?: ReactNode;
  className?: string;
  /** Takes the wording and colour from a booking or payment status */
  kind?: "booking" | "payment";
  status?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning",
  error: "bg-error-bg text-error",
  neutral: "bg-petal text-ink-2",
  info: "bg-info-bg text-info",
};

export default function Badge({ variant = "neutral", children, className, kind, status }: BadgeProps) {
  const display = kind && status ? (kind === "booking" ? bookingStatusDisplay(status) : paymentStatusDisplay(status)) : null;
  return (
    <span
      className={cn(
        "inline-flex min-h-6 shrink-0 items-center whitespace-nowrap rounded-[7px] px-2.5 py-0.5 text-[0.8125rem] font-semibold",
        toneClasses[display?.tone ?? variant],
        className,
      )}
    >
      {display?.label ?? children}
    </span>
  );
}
