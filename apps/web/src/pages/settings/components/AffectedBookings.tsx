import Dialog from "@/components/ui/Dialog";
import { apiErrorCode, apiErrorDetails } from "@/lib/apiError";
import { formatWhen, plural } from "@/lib/format";

export interface AffectedBooking {
  id: string;
  reference: string;
  appointmentAt: string;
  customerName: string;
  reason: string;
}

/** The API refuses a change that leaves bookings stranded until someone has seen the list. */
// eslint-disable-next-line react-refresh/only-export-components
export function affectedBookings(error: unknown): AffectedBooking[] | null {
  if (apiErrorCode(error) !== "BOOKINGS_AFFECTED") return null;
  return (apiErrorDetails(error) as { bookings?: AffectedBooking[] } | undefined)?.bookings ?? [];
}

interface Props {
  bookings: AffectedBooking[] | null;
  isSaving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function AffectedBookings({ bookings, isSaving, onConfirm, onCancel }: Props) {
  return (
    <Dialog
      open={bookings !== null}
      title={`${plural(bookings?.length ?? 0, "booking")} won't fit this change`}
      description="Nothing in the calendar is rescheduled by itself. After you save, reschedule these bookings or call the clients."
      confirmLabel="Save anyway"
      cancelLabel="Go back"
      isConfirming={isSaving}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <ul className="mt-4 max-h-60 overflow-y-auto text-[0.9375rem]">
        {bookings?.map((b) => (
          <li key={b.id} className="border-t border-line py-2.5">
            <span className="block font-semibold">{b.customerName}, {formatWhen(b.appointmentAt)}</span>
            <span className="block text-ink-2">{b.reason}</span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
