import { useEffect, useState } from "react";
import { Clock, RefreshCw, Smartphone, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatKes, formatPhone } from "@/lib/format";
import type { PublicBooking } from "@/lib/schemas";
import type { DepositState } from "../deposit";

type Waiting = Exclude<DepositState, "none" | "paid">;

const LOOK = {
  sent: { icon: Smartphone, tone: "bg-plum-strong text-white" },
  checking: { icon: RefreshCw, tone: "bg-petal text-plum-deep" },
  failed: { icon: TriangleAlert, tone: "bg-error-bg text-error" },
  expired: { icon: Clock, tone: "bg-warning-bg text-warning" },
  late: { icon: Clock, tone: "bg-warning-bg text-warning" },
} as const;

function words(state: Waiting, booking: PublicBooking, phone: string, holdMinutes: number | undefined): { title: string; text: React.ReactNode } {
  switch (state) {
    case "sent":
      return {
        title: "Check your phone",
        text: <>Enter your M-Pesa PIN to pay <strong className="text-ink">{formatKes(booking.amountDueKes)}</strong>. The prompt went to {formatPhone(phone)}.</>,
      };
    case "checking":
      return { title: "Still checking with M-Pesa", text: "Please don't pay again. This can take a minute." };
    case "failed":
      if (booking.paymentStatus === "CANCELLED") return { title: "The payment was cancelled", text: "You haven't been charged. Your time is still kept, so you can try again." };
      // No answer isn't proof that nothing was paid.
      if (booking.paymentStatus === "PENDING") return { title: "We haven't heard from M-Pesa", text: "If you got an M-Pesa message, wait a minute. If you didn't, try again. Your time is still kept." };
      return { title: "The payment didn't go through", text: "Your time is still kept, so you can try again." };
    case "expired":
      return {
        title: "We couldn't hold this time any longer",
        text: `${holdMinutes ? `The ${holdMinutes} minutes ran out` : "The time to pay ran out"} and we didn't receive a payment. Your services and details are saved.`,
      };
    case "late":
      return { title: "Your payment came too late", text: "The time was already free for others. We have your money on record, and the salon will contact you to pick a new time or refund you. Please don't pay again." };
  }
}

/** The last step while the deposit isn't paid. */
export function DepositStep({ state, booking, phone, holdMinutes, problem, titleRef }: {
  state: Waiting;
  booking: PublicBooking;
  phone: string;
  holdMinutes: number | undefined;
  problem: string | null;
  titleRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const { icon: Icon, tone } = LOOK[state];
  const { title, text } = words(state, booking, phone, holdMinutes);
  const payBy = booking.deposit?.payBy;
  return (
    <section className="flex flex-col items-center pt-4 text-center" aria-live="polite">
      <span aria-hidden="true" className={cn("flex h-29 w-21 items-center justify-center rounded-t-full rounded-b", tone)}><Icon size={36} /></span>
      <h1 ref={titleRef} tabIndex={-1} className="mt-5 max-w-90 font-display text-[1.875rem] leading-tight font-bold tracking-[-0.03em] outline-none">{title}</h1>
      <p className="mt-2 max-w-80 text-ink-2">{text}</p>
      {problem && <p role="alert" className="mt-4 rounded-(--radius-md) bg-error-bg px-4 py-3 text-error">{problem}</p>}
      {payBy && state !== "late" && state !== "expired" && <Countdown until={payBy} />}
    </section>
  );
}

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));
  return (
    <p className="mt-6">
      We're keeping your time for
      {/* Read out once, not every second */}
      <strong role="timer" aria-live="off" className="block font-display text-[2.5rem] leading-tight font-bold tabular-nums">
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </strong>
    </p>
  );
}
