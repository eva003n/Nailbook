import Button from "@/components/ui/Button";
import { useMarkArrived } from "@/hooks/useBookings";
import { useOnline } from "@/hooks/useOnline";
import { apiErrorMessage } from "@/lib/apiError";
import { firstName } from "@/lib/format";
import { useUiStore } from "@/store/ui.store";

interface ArrivedButtonProps {
  bookingId: string;
  clientName: string;
  variant?: "primary" | "secondary";
  className?: string;
}

/** Notes that a booked client came, so they don't show as late. */
export function ArrivedButton({ bookingId, clientName, variant = "secondary", className }: ArrivedButtonProps) {
  const arrived = useMarkArrived();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const onClick = () =>
    arrived.mutate(bookingId, {
      onSuccess: () => showToast({ type: "success", message: `${firstName(clientName)} is here.` }),
      onError: (error) => showToast({ type: "error", message: apiErrorMessage(error, "Couldn't save that. Check your connection and try again.") }),
    });
  return (
    <Button variant={variant} className={className} aria-label={`They're here: ${clientName}`} loading={arrived.isPending} disabled={!isOnline} onClick={onClick}>
      They're here
    </Button>
  );
}
