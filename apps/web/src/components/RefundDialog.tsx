import { useState } from "react";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import { apiErrorMessage } from "@/lib/apiError";
import { formatKes } from "@/lib/format";
import { useUiStore } from "@/store/ui.store";
import { useRecordRefund } from "@/hooks/usePayments";

interface RefundDialogProps {
  payment: { id: string; amountKes: number | null } | null;
  clientName: string;
  onClose: () => void;
}

export function RefundDialog({ payment, clientName, onClose }: RefundDialogProps) {
  const [reason, setReason] = useState("");
  const refund = useRecordRefund();
  const showToast = useUiStore((s) => s.showToast);

  return (
    <Dialog
      open={payment !== null}
      title="Have you sent the money back?"
      description={`Nailbook doesn't send money. Send ${formatKes(payment?.amountKes ?? 0)} to ${clientName} by M-Pesa or cash first, then record it here.`}
      confirmLabel="Yes, record the refund"
      cancelLabel="Not yet"
      isConfirming={refund.isPending}
      onConfirm={() => {
        if (!payment) return;
        refund.mutate(
          { paymentId: payment.id, reason: reason.trim() || undefined },
          {
            onSuccess: () => showToast({ type: "success", message: "Refund recorded." }),
            onError: (error) => showToast({ type: "error", message: apiErrorMessage(error, "Couldn't record the refund. Try again.") }),
            onSettled: onClose,
          },
        );
      }}
      onCancel={onClose}
    >
      <div className="mt-4">
        <Input label="Reason (optional)" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Dialog>
  );
}
