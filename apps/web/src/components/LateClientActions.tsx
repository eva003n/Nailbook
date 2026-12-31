import { useCallback, useState } from "react";
import { ArrivedButton } from "@/components/ArrivedButton";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import Skeleton from "@/components/ui/Skeleton";
import { useBooking, useMarkNoShow } from "@/hooks/useBookings";
import { useIfFreed } from "@/hooks/useWalkIns";
import { useOnline } from "@/hooks/useOnline";
import { apiErrorMessage } from "@/lib/apiError";
import { NO_SHOW_MINUTES, type LateClient } from "@/lib/day";
import { endOf, firstName, formatKes, formatTime, phoneHref } from "@/lib/format";
import { useUiStore } from "@/store/ui.store";

const callClasses = {
  primary: "bg-plum-strong text-white hover:bg-plum-hover",
  secondary: "border border-border-strong bg-surface text-ink hover:bg-petal",
};

function CallLink({ name, phone, look, className = "" }: { name: string; phone: string; look: keyof typeof callClasses; className?: string }) {
  return (
    <a href={phoneHref(phone)} className={`inline-flex min-h-11 items-center justify-center rounded-(--radius-md) px-4.5 text-[0.9375rem] font-semibold ${callClasses[look]} ${className}`}>
      Call {name}
    </a>
  );
}

/** What staff should do about a late client, in one line. */
// eslint-disable-next-line react-refresh/only-export-components
export function lateAdvice({ entry, technician, minutes }: LateClient): string {
  if (entry.booking.limited) return `${technician.name} or the front desk can call them.`;
  if (minutes >= NO_SHOW_MINUTES) return "You can mark a no-show now, or keep waiting.";
  return `The chair is kept until at least ${formatTime(endOf(entry.startsAt, NO_SHOW_MINUTES))}. Call to ask if they're coming.`;
}

/** Call them, note that they came, or after 30 minutes mark a no-show. Nothing for a colleague's client. */
export function LateClientActions({ late, fill }: { late: LateClient; fill?: boolean }) {
  const { booking } = late.entry;
  const name = firstName(booking.customer.name);
  const { isOnline } = useOnline();
  const [asking, setAsking] = useState(false);
  const close = useCallback(() => setAsking(false), []);
  if (booking.limited) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {booking.customer.phone && <CallLink name={name} phone={booking.customer.phone} look="primary" className={fill ? "flex-1" : ""} />}
      <ArrivedButton bookingId={booking.id} clientName={booking.customer.name} className={fill ? "flex-1" : ""} />
      {late.minutes >= NO_SHOW_MINUTES && (
        <Button variant="secondary" className={fill ? "flex-1" : ""} disabled={!isOnline} onClick={() => setAsking(true)}>Mark a no-show</Button>
      )}
      {asking && <NoShowSheet late={late} onClose={close} />}
    </div>
  );
}

/** Shows what a no-show does before staff decide. It can't be undone, so waiting is the main choice. */
function NoShowSheet({ late: { entry, technician, minutes }, onClose }: { late: LateClient; onClose: () => void }) {
  const { booking } = entry;
  const name = firstName(booking.customer.name);
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const { data: detail } = useBooking(booking.id);
  const noShow = useMarkNoShow();
  // Once it is marked there is nothing left to free.
  const { data: freed, isLoading } = useIfFreed(booking.id, !noShow.isPending && !noShow.isSuccess);
  const deposit = detail?.payments.find((p) => p.kind === "DEPOSIT" && p.status === "SUCCESS");
  const next = freed?.next;

  const onMark = () =>
    noShow.mutate(booking.id, {
      onSuccess: () => {
        showToast({ type: "success", message: `${name} is marked as a no-show.` });
        onClose();
      },
      onError: (error) => showToast({ type: "error", message: apiErrorMessage(error, "Couldn't save that. Check your connection and try again.") }),
    });

  return (
    <BottomSheet open title={`Mark ${name} as a no-show?`} onClose={onClose}>
      <p>Booked at {formatTime(entry.startsAt)} with {technician.name}. Now {minutes} minutes late.</p>
      <p className="mt-4 mb-1.5 text-sm font-semibold">If you do</p>
      <ul className="divide-y divide-line rounded-(--radius-lg) bg-paper px-4">
        {deposit && <li className="py-2.5">The deposit of <strong>{formatKes(deposit.amountKes ?? 0)} is kept</strong>.</li>}
        {isLoading && <li className="py-2.5"><Skeleton height={20} /></li>}
        {freed && (
          <li className="py-2.5">
            {freed.free ? (
              <>{technician.name} is <strong>free until {freed.free.closes ? "closing" : formatTime(freed.free.until)}</strong>.</>
            ) : (
              <>{technician.name} still isn't free right now.</>
            )}
          </li>
        )}
        {next && (
          <li className="py-2.5">
            <strong>{next.name ?? "Someone waiting"}</strong> is next, and the {next.services.join(" and ")} fits. Done by {formatTime(next.doneAt)}.
          </li>
        )}
        {!freed && !isLoading && <li className="py-2.5">The rest of the time becomes free.</li>}
      </ul>
      <div className="mt-5 flex flex-col gap-2">
        <Button variant="destructive" loading={noShow.isPending} disabled={!isOnline} onClick={onMark}>Mark as a no-show</Button>
        {booking.customer.phone && <CallLink name={name} phone={booking.customer.phone} look="secondary" />}
        <Button onClick={onClose}>Keep waiting</Button>
      </div>
    </BottomSheet>
  );
}
