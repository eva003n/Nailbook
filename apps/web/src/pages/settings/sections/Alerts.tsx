import Toggle from "@/components/ui/Toggle";
import { usePushSubscription } from "@/hooks/usePushSubscription";

/** Alerts on this device, with the reason when they can't be turned on. */
export function Alerts() {
  const { status, loading, initializing, error, isSubscribed, subscribe, unSubscribe } = usePushSubscription();
  const blocked = status === "unsupported" || status === "denied";
  const hint =
    status === "unsupported"
      ? "This browser can't show alerts. On an iPhone, put Nailbook on the home screen first."
      : status === "denied"
        ? "Alerts are blocked. Allow notifications for this site in the browser's settings."
        : (error ?? "New bookings, changes and payments that need you.");
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span>
        <span className="block font-semibold">Alerts on this device</span>
        <span className="block text-[0.9375rem] text-ink-2">{hint}</span>
      </span>
      <Toggle checked={isSubscribed} onChange={(on) => (on ? subscribe() : unSubscribe())} disabled={blocked || loading || initializing} ariaLabel="Alerts on this device" />
    </div>
  );
}
