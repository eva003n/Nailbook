import { useCallback, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Phone } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import ErrorState from "@/components/ui/ErrorState";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { TextButton, TextLink } from "@/components/ui/TextButton";
import { useOnline } from "@/hooks/useOnline";
import { useNow } from "@/hooks/useNow";
import { seesAllClients } from "@/lib/roles";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";
import { apiErrorMessage } from "@/lib/apiError";
import { endOf, firstName, formatDateShort, formatKes, formatPhone, formatTime, formatWhen, isToday, phoneHref } from "@/lib/format";
import { bookingTechnician } from "@/lib/serviceCategory";
import { bookingBadges, canBePaid, isConfirmed, isOpen } from "@/lib/status";
import type { Booking } from "@/lib/schemas";
import {
  useApproveBooking,
  useBooking,
  useCancelBooking,
  useCompleteBooking,
  useDeleteBooking,
  useMarkNoShow,
  useMarkPaid,
  useSendPaymentRequest,
} from "@/hooks/useBookings";
import { RefundDialog } from "@/components/RefundDialog";
import { RunningLateSheet } from "@/components/RunningLateSheet";
import { ArrivedButton } from "@/components/ArrivedButton";
import { isExpected, NO_SHOW_MINUTES } from "@/lib/day";
import { PromptNumberSheet } from "./components/PromptNumberSheet";
import { NotesPanel } from "./components/NotesPanel";
import { bookingTimeline, messageName, messageState } from "./history";
import { clientTold } from "@/lib/messages";

type Question = "cancel" | "complete" | "no-show" | "paid" | "delete" | null;

export function BookingDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { data: booking, isLoading, error, refetch } = useBooking(id);

  if (isLoading) {
    return (
      <StaffPage>
        <PageHeader title="Booking" backTo="/admin/bookings" backLabel="Back to bookings" />
        <Skeleton height={240} />
        <Skeleton height={200} />
      </StaffPage>
    );
  }
  if (error || !booking) {
    return (
      <StaffPage>
        <PageHeader title="Booking" backTo="/admin/bookings" backLabel="Back to bookings" />
        <ErrorState
          heading="Couldn't open this booking"
          message={apiErrorMessage(error, "Check your connection and try again.")}
          onRetry={() => void refetch()}
        />
      </StaffPage>
    );
  }
  return <BookingDetail booking={booking} />;
}

function BookingDetail({ booking }: { booking: Booking }) {
  const navigate = useNavigate();
  const now = useNow();
  const { isOnline } = useOnline();
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  const isFrontDesk = useAuthStore((s) => seesAllClients(s.user?.role));
  const showToast = useUiStore((s) => s.showToast);
  const [question, setQuestion] = useState<Question>(null);
  const [reason, setReason] = useState("");
  const [refunding, setRefunding] = useState(false);
  const [tellingLate, setTellingLate] = useState(false);
  const [askingNumber, setAskingNumber] = useState(false);
  const stopAsking = useCallback(() => setAskingNumber(false), []);

  const approve = useApproveBooking();
  const cancel = useCancelBooking();
  const complete = useCompleteBooking();
  const noShow = useMarkNoShow();
  const markPaid = useMarkPaid();
  const prompt = useSendPaymentRequest();
  const remove = useDeleteBooking();

  const { customer, payment } = booking;
  const name = firstName(customer.name);
  const technician = bookingTechnician(booking);
  const badges = bookingBadges(booking);
  const waitingForDeposit = booking.status === "PENDING" && booking.holdExpiresAt !== null;
  const received = booking.payments.filter((p) => p.status === "SUCCESS");
  const receivedKes = received.reduce((sum, p) => sum + (p.amountKes ?? 0), 0);
  const refundDueKes = booking.refunds.filter((r) => r.status === "DUE").reduce((sum, r) => sum + r.amountKes, 0);
  const deposit = received.find((p) => p.kind === "DEPOSIT");
  const paid = booking.paymentStatus === "SUCCESS";
  const { limited } = booking;
  const open = isOpen(booking.status);
  const confirmed = isConfirmed(booking.status) && !limited;
  const started = Date.parse(booking.appointmentAt) <= now.getTime();
  const payable = canBePaid(booking.status, booking.paymentStatus);
  const { phone } = customer;
  const isWalkIn = booking.source === "WALK_IN";
  const hasName = !isWalkIn || customer.name !== "Walk-in";
  const expected = isExpected({ ...booking, startsAt: booking.appointmentAt }, now);
  // Someone who came can't be a no-show, and nobody can before 30 minutes.
  const canBeMissed = !booking.arrivedAt && now.getTime() >= Date.parse(booking.appointmentAt) + NO_SHOW_MINUTES * 60_000;
  const services = booking.services ?? [];
  const pageUrl = `/admin/bookings/${booking.id}`;

  /** Shared ending for every action: say what happened, close the question. */
  const result = (done: string) => ({
    onSuccess: () => {
      showToast({ type: "success", message: done });
      setQuestion(null);
    },
    onError: (error: unknown) => {
      showToast({ type: "error", message: apiErrorMessage(error, "That didn't work. Check your connection and try again.") });
      setQuestion(null);
    },
  });

  const sendPrompt = (phoneNumber: string) => {
    const { onSuccess, onError } = result(`M-Pesa prompt sent to ${formatPhone(phoneNumber)}.`);
    prompt.mutate({ bookingId: booking.id, phoneNumber }, {
      onError,
      onSuccess: () => {
        onSuccess();
        stopAsking();
      },
    });
  };

  return (
    <StaffPage>
      <PageHeader
        title={`Booking ${booking.reference}`}
        backTo="/admin/bookings"
        backLabel="Back to bookings"
        action={
          <>
            <Badge kind="booking" status={badges.booking} />
            <Badge kind="payment" status={badges.payment} />
          </>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel>
            <div className="flex items-center gap-4">
              <Avatar name={customer.name} size="lg" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-[1.375rem] font-bold tracking-[-0.02em]">{customer.name}</h2>
                <p className="text-ink-2">{phone ? formatPhone(phone) : isWalkIn && !limited ? "Walk-in, no phone number" : technician ? `${technician.name}'s client` : "A colleague's client"}</p>
              </div>
              {phone && (
                <a
                  href={phoneHref(phone)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-(--radius-md) border border-border-strong px-4 font-semibold hover:bg-petal"
                >
                  <Phone size={18} aria-hidden="true" />
                  Call
                </a>
              )}
            </div>
            <div className="mt-4 rounded-(--radius-lg) bg-petal px-4.5 py-4">
              <p className="font-display text-xl font-bold tracking-[-0.01em]">
                {formatDateShort(booking.appointmentAt)}, {formatTime(booking.appointmentAt)}
              </p>
              <p>
                Until {formatTime(endOf(booking.appointmentAt, booking.durationMinutes))}
                {technician ? ` with ${technician.name}` : ""}
              </p>
            </div>
            {booking.approvalUrgent && isFrontDesk && <Badge variant="error" className="mt-4">Urgent: visit is today</Badge>}
            {waitingForDeposit && booking.holdExpiresAt && (
              <p className="mt-4 rounded-(--radius-md) bg-warning-bg px-4 py-3 text-[0.9375rem] text-warning">
                {name} has until {formatTime(booking.holdExpiresAt)} to pay the {formatKes(booking.depositKes)} deposit. Then the time is free again. Approve it only if you don't need the deposit first.
              </p>
            )}
            {booking.status === "PENDING" && isFrontDesk && (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                <Button
                  loading={approve.isPending}
                  disabled={!isOnline}
                  onClick={() => approve.mutate(booking.id, result(`Booking approved. ${clientTold(customer)}`))}
                >
                  Approve booking
                </Button>
                <Button variant="secondary" fullWidth disabled={!isOnline} onClick={() => setQuestion("cancel")}>{deposit ? "Reject and refund" : "Reject"}</Button>
              </div>
            )}
            {booking.status === "PENDING" && !isFrontDesk && (
              <p className="mt-4 text-[0.9375rem] text-ink-2">The owner or reception still has to approve this booking.</p>
            )}
            {confirmed && booking.arrivedAt && !isWalkIn && (
              <p className="mt-4 font-semibold text-success">Here since {formatTime(booking.arrivedAt)}</p>
            )}
            {(expected || (confirmed && started)) && (
              <div className="mt-4 flex flex-wrap gap-2.5 *:flex-[1_1_150px]">
                {expected && <ArrivedButton bookingId={booking.id} clientName={customer.name} variant="primary" />}
                {confirmed && started && (
                  <Button variant={expected ? "secondary" : "primary"} disabled={!isOnline} onClick={() => setQuestion("complete")}>Mark as completed</Button>
                )}
                {confirmed && canBeMissed && (
                  <Button variant="secondary" disabled={!isOnline} onClick={() => setQuestion("no-show")}>Client didn't come</Button>
                )}
              </div>
            )}
          </Panel>

          <Panel title="Services and payment">
            {services.map(({ service }) => (
              <PanelRow key={service.id} label={service.name}>
                <span className="tabular-nums">{service.priceKes === undefined || services.length === 1 ? formatKes(booking.priceKes) : formatKes(service.priceKes)}</span>
              </PanelRow>
            ))}
            {received.map((p) => (
              <PanelRow
                key={p.id}
                label={`${p.kind === "DEPOSIT" ? "Deposit" : "Paid"}${p.mpesaReceiptNumber ? `, M-Pesa ${p.mpesaReceiptNumber}` : p.kind === "DEPOSIT" ? "" : " at the salon"}`}
              >
                <span className="tabular-nums">{formatKes(p.amountKes ?? 0)}</span>
              </PanelRow>
            ))}
            <PanelRow label={open || payable ? "Left to pay" : "Total"} strong>
              {formatKes(open || payable ? Math.max(0, booking.priceKes - receivedKes) : booking.priceKes)}
            </PanelRow>
            {booking.depositKept && <p className="mt-1 text-[0.9375rem] text-ink-2">The salon keeps the deposit, because the booking was cancelled late or missed.</p>}
            {refundDueKes > 0 && (
              <p className="mt-1 rounded-(--radius-md) bg-warning-bg px-4 py-3 text-[0.9375rem] text-warning">
                {formatKes(refundDueKes)} has to go back to {name}. {isOwner ? "Send it, then record it under Payments." : "The owner sends it."}
              </p>
            )}
            {booking.paymentStatus === "IN_REVIEW" && (
              <p className="mt-1 rounded-(--radius-md) bg-warning-bg px-4 py-3 text-[0.9375rem] text-warning">
                {payment?.failureReason ?? "This payment needs checking."}{" "}
                {isOwner ? "Compare it with the M-Pesa statement, then record it or refund it." : "The owner is checking it."}
              </p>
            )}
            {payable && payment?.failureReason && (
              <p className="mt-1 text-[0.9375rem] text-ink-2">Last M-Pesa try: {payment.failureReason}</p>
            )}
            {(payable || (booking.paymentStatus === "IN_REVIEW" && isOwner)) && (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {payable && (phone || !limited) && (
                  <Button loading={prompt.isPending} disabled={!isOnline} onClick={() => (phone ? sendPrompt(phone) : setAskingNumber(true))}>
                    Send M-Pesa prompt
                  </Button>
                )}
                {isFrontDesk && (
                  <Button variant="secondary" fullWidth disabled={!isOnline} onClick={() => setQuestion("paid")}>
                    {booking.paymentStatus === "IN_REVIEW" ? "Record as paid" : "Paid in cash"}
                  </Button>
                )}
              </div>
            )}
            {isOwner && payment && (booking.paymentStatus === "SUCCESS" || booking.paymentStatus === "IN_REVIEW") && (
              <TextButton className="mt-2" disabled={!isOnline} onClick={() => setRefunding(true)}>Record a refund</TextButton>
            )}
          </Panel>

          <Panel title="History">
            {bookingTimeline(booking).map((row) => (
              <PanelRow
                key={row.key}
                label={
                  <>
                    {row.label}
                    {row.detail && <span className="block text-sm text-ink-2">{row.detail}</span>}
                  </>
                }
              >
                <span className="whitespace-nowrap text-ink-2">{formatWhen(row.at)}</span>
              </PanelRow>
            ))}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {!limited && <NotesPanel booking={booking} />}
          {(booking.notifications?.length ?? 0) > 0 && (
            <Panel title={`Messages to ${name}`}>
              {booking.notifications
                ?.filter((m) => m.status !== "CANCELLED")
                .map((message) => {
                  const state = messageState(message);
                  const at = message.sentAt ?? message.scheduledAt;
                  return (
                    <PanelRow
                      key={message.id}
                      label={
                        <>
                          {messageName(message)}
                          <span className="block text-sm text-ink-2">
                            {state.tone === "error" ? (message.lastError ?? "It couldn't be sent") : at ? formatWhen(at) : "Shortly"}
                          </span>
                        </>
                      }
                    >
                      <Badge variant={state.tone}>{state.label}</Badge>
                    </PanelRow>
                  );
                })}
            </Panel>
          )}
          {open && limited && (
            <Panel title="Change this booking">
              <p className="text-[0.9375rem] text-ink-2">This is a colleague's booking. Ask the owner to change it.</p>
            </Panel>
          )}
          {open && !limited && (
            <Panel title="Change this booking">
              <div className="flex flex-col gap-2.5">
                {confirmed && !booking.arrivedAt && isToday(booking.appointmentAt) && (
                  <Button variant="secondary" fullWidth disabled={!isOnline} onClick={() => setTellingLate(true)}>Running late</Button>
                )}
                <Button variant="secondary" fullWidth disabled={!isOnline} onClick={() => navigate(`${pageUrl}/reschedule`)}>Reschedule</Button>
                <Button variant="secondary" fullWidth disabled={!isOnline} onClick={() => navigate(`${pageUrl}/reschedule?change=technician`)}>Change technician</Button>
                <Button variant="destructive" fullWidth disabled={!isOnline} onClick={() => setQuestion("cancel")}>Cancel booking</Button>
              </div>
            </Panel>
          )}
          {!open && isOwner && !["SUCCESS", "REFUNDED", "IN_REVIEW"].includes(booking.paymentStatus) && (
            <TextButton className="self-start text-error" disabled={!isOnline} onClick={() => setQuestion("delete")}>Delete this booking</TextButton>
          )}
          <TextLink to={`/admin/calendar?date=${booking.appointmentAt.slice(0, 10)}`} className="self-start">See this day in the calendar</TextLink>
        </div>
      </div>

      <Dialog
        open={question === "cancel"}
        title={booking.status === "PENDING" ? `Reject ${name}'s booking?` : `Cancel ${name}'s booking?`}
        description={`${formatDateShort(booking.appointmentAt)}, ${formatTime(booking.appointmentAt)} becomes free for other clients. ${clientTold(customer)}${receivedKes > 0 ? ` ${name} has paid ${formatKes(receivedKes)}, so the owner still has to send it back.` : ""}`}
        confirmLabel={booking.status === "PENDING" ? "Reject booking" : "Cancel booking"}
        cancelLabel="Keep the booking"
        destructive
        isConfirming={cancel.isPending}
        onConfirm={() => cancel.mutate({ id: booking.id, reason: reason.trim() || undefined }, result(`Booking cancelled. ${clientTold(customer)}`))}
        onCancel={() => setQuestion(null)}
      >
        <div className="mt-4">
          <Input label={`Reason, shown to ${name} (optional)`} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Dialog>
      <Dialog
        open={question === "complete"}
        title="Mark as completed?"
        description={paid ? `${name} has paid.` : `${name} hasn't paid yet. You can still take payment afterwards.`}
        confirmLabel="Mark as completed"
        cancelLabel="Not yet"
        isConfirming={complete.isPending}
        onConfirm={() => complete.mutate(booking.id, result("Booking completed."))}
        onCancel={() => setQuestion(null)}
      />
      <Dialog
        open={question === "no-show"}
        title={`${name} didn't come?`}
        description={`The booking is marked as a no-show and the rest of the time becomes free.${deposit ? ` The salon keeps the ${formatKes(deposit.amountKes ?? 0)} deposit.` : ""}`}
        confirmLabel="Mark as a no-show"
        cancelLabel="Go back"
        isConfirming={noShow.isPending}
        onConfirm={() => noShow.mutate(booking.id, result("Marked as a no-show."))}
        onCancel={() => setQuestion(null)}
      />
      <Dialog
        open={question === "paid"}
        title={booking.paymentStatus === "IN_REVIEW" ? "Record this payment?" : "Paid in cash?"}
        description={
          booking.paymentStatus === "IN_REVIEW"
            ? `This records ${formatKes(payment?.amountKes ?? booking.priceKes)} as paid. Do it only after checking the M-Pesa statement.`
            : `This records ${formatKes(booking.priceKes - receivedKes)} as received at the salon.`
        }
        confirmLabel="Record as paid"
        cancelLabel="Go back"
        isConfirming={markPaid.isPending}
        onConfirm={() => markPaid.mutate(booking.id, result("Payment recorded."))}
        onCancel={() => setQuestion(null)}
      />
      {askingNumber && (
        <PromptNumberSheet
          name={hasName ? name : null}
          amountKes={Math.max(0, booking.priceKes - receivedKes)}
          isSending={prompt.isPending}
          onSend={sendPrompt}
          onClose={stopAsking}
        />
      )}
      {tellingLate && <RunningLateSheet booking={booking} onClose={() => setTellingLate(false)} />}
      <RefundDialog payment={refunding && payment ? payment : null} clientName={name} onClose={() => setRefunding(false)} />
      <Dialog
        open={question === "delete"}
        title="Delete this booking?"
        description={`${customer.name}'s booking disappears from every list. You can't undo this.`}
        confirmLabel="Delete booking"
        cancelLabel="Keep it"
        destructive
        isConfirming={remove.isPending}
        onConfirm={() => {
          const { onSuccess, onError } = result("Booking deleted.");
          remove.mutate(booking.id, {
            onError,
            onSuccess: () => {
              onSuccess();
              navigate("/admin/bookings", { replace: true });
            },
          });
        }}
        onCancel={() => setQuestion(null)}
      />
    </StaffPage>
  );
}
