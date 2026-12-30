import { useState } from "react";
import { RefundDialog } from "@/components/RefundDialog";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useRefundsDue } from "@/hooks/usePayments";
import { formatKes, formatPhone, formatWhen } from "@/lib/format";
import type { Refund } from "@/lib/schemas";

/** Money the owner still has to send back. Hidden when there is none. */
export function RefundsDue() {
  const { data = [], error, refetch } = useRefundsDue();
  const [paying, setPaying] = useState<Refund | null>(null);
  if (error) {
    return (
      <Panel title="Refunds due">
        <p role="alert" className="mb-3 text-error">We couldn't check if refunds are due.</p>
        <Button variant="secondary" onClick={() => void refetch()}>Try again</Button>
      </Panel>
    );
  }
  if (data.length === 0) return null;
  return (
    <Panel title="Refunds due" action={<Badge variant="warning">{data.length} to pay</Badge>}>
      <p className="mb-3 text-[0.9375rem] text-ink-2">Send the money from M-Pesa first, then record it here.</p>
      <ul className="lg:grid lg:grid-cols-2 lg:gap-x-8">
        {data.map((r) => {
          const phone = r.payment.phoneNumber ?? r.booking.customer.phone;
          return (
          <li key={r.id} className="border-t border-line py-3.5">
            <p className="font-semibold">{r.booking.customer.name}, {formatKes(r.amountKes)}</p>
            <p className="text-[0.9375rem] text-ink-2">{r.reason}, {formatWhen(r.createdAt)}</p>
            <p className="text-[0.9375rem] text-ink-2">
              {[phone && formatPhone(phone), r.payment.mpesaReceiptNumber && `paid with ${r.payment.mpesaReceiptNumber}`].filter(Boolean).join(", ") || "No phone number"}
            </p>
            <Button variant="secondary" className="mt-2.5" aria-label={`Record the refund to ${r.booking.customer.name}`} onClick={() => setPaying(r)}>Record refund</Button>
          </li>
          );
        })}
      </ul>
      <RefundDialog
        payment={paying && { id: paying.payment.id, amountKes: paying.amountKes }}
        clientName={paying?.booking.customer.name ?? ""}
        onClose={() => setPaying(null)}
      />
    </Panel>
  );
}
