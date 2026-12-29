import { useNavigate } from "react-router-dom";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import { useApproveBooking } from "@/hooks/useBookings";
import { clientTold } from "@/lib/messages";
import { useUiStore } from "@/store/ui.store";
import { useOnline } from "@/hooks/useOnline";
import { apiErrorMessage } from "@/lib/apiError";
import { formatKes, formatWhen } from "@/lib/format";
import { bookingServiceLabel, bookingTechnician } from "@/lib/serviceCategory";
import type { Booking } from "@/lib/schemas";

/** A booking the owner still has to approve. */
export function ApprovalCard({ booking }: { booking: Booking }) {
  const navigate = useNavigate();
  const showToast = useUiStore((s) => s.showToast);
  const { isOnline } = useOnline();
  const approve = useApproveBooking();
  const technician = bookingTechnician(booking);
  const deposit = booking.payments.find((p) => p.kind === "DEPOSIT" && p.status === "SUCCESS");

  const onApprove = () =>
    approve.mutate(booking.id, {
      onSuccess: () => showToast({ type: "success", message: `Booking approved. ${clientTold(booking.customer)}` }),
      onError: (error) => showToast({ type: "error", message: apiErrorMessage(error, "Couldn't approve the booking. Try again.") }),
    });

  return (
    <article className="flex flex-col gap-3 border-t border-line py-4" aria-label={`Booking from ${booking.customer.name}`}>
      <div className="flex items-center gap-3">
        <Avatar name={booking.customer.name} />
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{booking.customer.name}</p>
          <p className="truncate text-[0.9375rem] text-ink-2">{bookingServiceLabel(booking)}</p>
        </div>
      </div>
      {booking.approvalUrgent && <Badge variant="error" className="self-start">Urgent: visit is today</Badge>}
      <p className="text-[0.9375rem] text-ink">
        {formatWhen(booking.appointmentAt)}
        {technician ? ` with ${technician.name}` : ""}
        <span className="block text-ink-2">{deposit ? `Deposit paid: ${formatKes(deposit.amountKes ?? 0)}` : formatKes(booking.priceKes)}</span>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={onApprove} loading={approve.isPending} disabled={!isOnline}>Approve</Button>
        <Button variant="secondary" fullWidth onClick={() => navigate(`/admin/bookings/${booking.id}`)}>Details</Button>
      </div>
    </article>
  );
}
