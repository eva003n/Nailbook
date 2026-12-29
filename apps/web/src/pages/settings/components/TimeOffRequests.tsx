import { useState } from "react";
import { Link } from "react-router-dom";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import { useAnswerTimeOff, useTimeOffRequests } from "@/hooks/useTechnicians";
import { useOnline } from "@/hooks/useOnline";
import { apiErrorCode, apiErrorDetails, apiErrorMessage } from "@/lib/apiError";
import { formatWhen } from "@/lib/format";
import type { Technician, TimeOffRequest } from "@/lib/schemas";
import { TIME_OFF_NAMES, formatPeriod } from "@/lib/timeOff";
import { useUiStore } from "@/store/ui.store";
import type { AffectedBooking } from "./AffectedBookings";

/** Requests one technician is still waiting for. */
export function TimeOffRequests({ technician }: { technician: Technician }) {
  const { data = [] } = useTimeOffRequests();
  return (
    <ul>
      {data
        .filter((r) => r.technicianId === technician.id && r.status === "WAITING")
        .map((request) => <WaitingRequest key={request.id} request={request} name={technician.name} />)}
    </ul>
  );
}

function WaitingRequest({ request, name }: { request: TimeOffRequest; name: string }) {
  const answer = useAnswerTimeOff();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const [clashes, setClashes] = useState<AffectedBooking[]>([]);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState("");
  const failed = (error: unknown) => showToast({ type: "error", message: apiErrorMessage(error, "Couldn't save the answer. Try again.") });

  const onApprove = () =>
    answer.mutate(
      { id: request.id, action: "approve" },
      {
        onSuccess: () => showToast({ type: "success", message: `Approved. Clients can't book ${name} then.` }),
        onError: (error) => {
          if (apiErrorCode(error) !== "TIME_OFF_CLASHES") return failed(error);
          const { bookings = [] } = (apiErrorDetails(error) ?? {}) as { bookings?: AffectedBooking[] };
          setClashes(bookings);
          if (bookings.length === 0) failed(error); // other time off is in the way
        },
      },
    );

  return (
    <li className="border-t border-line py-3">
      <div className="flex items-start justify-between gap-3">
        <span>
          <span className="block font-semibold">{formatPeriod(request)}</span>
          <span className="block text-[0.9375rem] text-ink-2">{TIME_OFF_NAMES[request.type]}{request.note && `. “${request.note}”`}</span>
        </span>
        <Badge variant="warning">Waiting for you</Badge>
      </div>
      {clashes.length > 0 && (
        <div role="alert" className="mt-2 rounded-(--radius-md) bg-warning-bg px-4 py-3 text-[0.9375rem]">
          <p className="font-semibold text-warning">{clashes.length === 1 ? "1 booking is" : `${clashes.length} bookings are`} in the way. Reschedule first, then approve.</p>
          <ul>
            {clashes.map((b) => (
              <li key={b.id}><Link to={`/admin/bookings/${b.id}`} className="inline-flex min-h-11 items-center font-semibold underline">{b.customerName}, {formatWhen(b.appointmentAt)}</Link></li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <Button type="button" fullWidth={false} loading={answer.isPending} disabled={!isOnline} onClick={onApprove}>Approve</Button>
        <Button type="button" variant="secondary" disabled={!isOnline || answer.isPending} onClick={() => setRefusing(true)}>Refuse</Button>
      </div>
      <Dialog
        open={refusing}
        title={`Refuse ${name}'s request?`}
        description={`${formatPeriod(request)}. ${name} sees your reason.`}
        confirmLabel="Refuse"
        cancelLabel="Go back"
        isConfirming={answer.isPending}
        onConfirm={() => {
          if (reason.trim().length < 2) return showToast({ type: "error", message: "Write a short reason first." });
          answer.mutate({ id: request.id, action: "refuse", reason: reason.trim() }, { onError: failed, onSettled: () => setRefusing(false) });
        }}
        onCancel={() => setRefusing(false)}
      >
        <div className="mt-4">
          <Input label="Reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Dialog>
    </li>
  );
}
