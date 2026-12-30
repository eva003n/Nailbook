import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useSearchParams } from "react-router-dom";
import { Smartphone } from "lucide-react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import { PhoneField } from "@/components/ui/PhoneField";
import { DayAndTime } from "./components/DayAndTime";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { SiteButtonLink, SiteContainer } from "@/components/site/SiteLayout";
import { apiErrorMessage } from "@/lib/apiError";
import { formatDateShort, formatDuration, formatKes, formatTime, phoneHref } from "@/lib/format";
import { phoneField, tidyPhone, toKenyanPhone } from "@/lib/phone";
import type { PublicBooking } from "@/lib/schemas";
import {
  useCancelOwnBooking, usePayOwnBooking, usePublicBooking, usePublicBookingRules, useRescheduleOwnBooking, type Lookup,
} from "./hooks/usePublic";
import { SALON } from "./siteContent";

const title = "font-display text-[2.25rem] leading-tight font-bold tracking-[-0.03em] md:text-[2.625rem]";
const when = (iso: string) => `${formatDateShort(iso)}, ${formatTime(iso)}`;

export function MyBookingPage() {
  const [params] = useSearchParams();
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const query = usePublicBooking(lookup);

  if (lookup && query.data) return <YourBooking booking={query.data} lookup={lookup} onReset={() => setLookup(null)} />;
  return (
    <FindBooking
      reference={params.get("ref") ?? ""}
      isLoading={query.isLoading}
      problem={query.error ? apiErrorMessage(query.error, "We couldn't check. Try again when you're online.") : null}
      onFind={(next) => {
        if (lookup && lookup.reference === next.reference && lookup.phone === next.phone) void query.refetch();
        setLookup(next);
      }}
    />
  );
}

interface FindBookingProps {
  reference: string;
  isLoading: boolean;
  problem: string | null;
  onFind: (lookup: Lookup) => void;
}

const FindSchema = z.object({
  reference: z.string().trim().min(3, "Enter your booking reference"),
  phone: phoneField,
});
type FindFields = z.infer<typeof FindSchema>;

function FindBooking({ reference: known, isLoading, problem, onFind }: FindBookingProps) {
  const { register, handleSubmit, formState: { errors } } = useForm<FindFields>({
    resolver: zodResolver(FindSchema),
    defaultValues: { reference: known, phone: "" },
  });
  const onSubmit = ({ reference, phone }: FindFields) => onFind({ reference: reference.toUpperCase(), phone: toKenyanPhone(phone) ?? phone });

  return (
    <SiteContainer className="pt-12 pb-20">
      <form
        noValidate
        className="mx-auto flex max-w-110 flex-col gap-5"
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      >
        <div>
          <h1 className={title}>Find your booking</h1>
          <p className="mt-1.5 text-[1.0625rem] text-ink-2">Use the reference from your SMS or email.</p>
        </div>
        <Input label="Booking reference" autoComplete="off" autoCapitalize="characters" error={errors.reference?.message} {...register("reference")} />
        <PhoneField label="Phone number you booked with" autoComplete="tel" error={errors.phone?.message} {...register("phone")} />
        {problem && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-error">{problem}</p>}
        <Button type="submit" size="lg" loading={isLoading}>Open my booking</Button>
      </form>
    </SiteContainer>
  );
}

function YourBooking({ booking, lookup, onReset }: { booking: PublicBooking; lookup: Lookup; onReset: () => void }) {
  const [rescheduling, setRescheduling] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const cancel = useCancelOwnBooking(lookup);
  const paid = booking.paymentStatus === "SUCCESS";
  const { deposit } = booking;
  const waitingForDeposit = booking.status === "PENDING" && Boolean(deposit?.payBy);
  const refundNote = !deposit
    ? paid ? " You've paid, so the salon will contact you about your refund." : ""
    : deposit.lostIfCancelled
      ? ` It is too late to cancel for free, so the salon keeps your ${formatKes(deposit.amountKes)} deposit.`
      : deposit.isPaid ? ` You get your ${formatKes(deposit.amountKes)} deposit back.` : "";

  return (
    <SiteContainer className="pt-10 pb-20 md:pt-12">
      <h1 className={title}>Your booking</h1>
      <p className="mt-1.5 mb-6 text-[1.0625rem] text-ink-2">
        Reference {booking.reference}.{" "}
        <button type="button" onClick={onReset} className="min-h-11 font-semibold text-plum-deep underline">Find another</button>
      </p>
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="rounded-(--radius-xl) bg-ground p-6 text-on-ground">
            <Badge kind="booking" status={waitingForDeposit ? "AWAITING_DEPOSIT" : booking.status} />
            <p className="mt-2.5 font-display text-[1.75rem] font-bold tracking-[-0.02em] md:text-[2rem]">{when(booking.appointmentAt)}</p>
            <p className="mt-1 text-on-ground-2">
              {booking.services.map((s) => s.name).join(", ")}
              {booking.technicianName ? ` with ${booking.technicianName}` : ""}, about {formatDuration(booking.durationMinutes)}
            </p>
          </section>
          {booking.status === "PENDING" && (
            <p className="rounded-(--radius-lg) bg-warning-bg px-5 py-4 text-warning">
              {waitingForDeposit && deposit?.payBy
                ? `Pay the ${formatKes(deposit.amountKes)} deposit by ${formatTime(deposit.payBy)} to keep your time.`
                : `Your time is kept while the salon checks your booking.${deposit ? "" : " You can pay here once it's approved."}`}
            </p>
          )}
          {deposit?.hasExpired && booking.paymentStatus !== "IN_REVIEW" && (
            <div className="rounded-(--radius-lg) bg-warning-bg px-5 py-4 text-warning">
              <p>The deposit wasn't paid in time, so this time is free for others again.</p>
              <SiteButtonLink to="/book" variant="secondary" className="mt-3">Pick another time</SiteButtonLink>
            </div>
          )}
          {problem && <p role="alert" className="rounded-(--radius-lg) bg-error-bg px-5 py-4 text-error">{problem}</p>}
          {booking.canChange && !rescheduling && (
            <Panel title="Need to change it?">
              {booking.canReschedule ? (
                <p className="mb-4">
                  {deposit?.freeCancelUntil && deposit.isPaid
                    ? <>You can reschedule or cancel for free until <strong>{when(deposit.freeCancelUntil)}</strong>. After that, call the salon to reschedule, and the salon keeps your deposit if you cancel.</>
                    : "You can reschedule or cancel until it starts."}
                </p>
              ) : (
                <p className="mb-4">
                  {deposit?.freeCancelUntil && <>Free changes ended <strong>{when(deposit.freeCancelUntil)}</strong>. </>}
                  To reschedule, please call the salon.
                  {deposit?.lostIfCancelled && ` If you cancel now, the salon keeps your ${formatKes(deposit.amountKes)} deposit.`}
                </p>
              )}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {booking.canReschedule ? (
                  <Button onClick={() => setRescheduling(true)}>Reschedule it</Button>
                ) : (
                  <SiteButtonLink to={phoneHref(SALON.phone)}>Call the salon</SiteButtonLink>
                )}
                <Button variant="destructive" onClick={() => setCancelling(true)}>Cancel it</Button>
              </div>
            </Panel>
          )}
          {booking.canReschedule && rescheduling && <Reschedule booking={booking} lookup={lookup} onClose={() => setRescheduling(false)} />}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Payment booking={booking} lookup={lookup} />
          <Panel title="Where to come">
            <address className="leading-loose not-italic">
              {SALON.address}
              <br />
              {SALON.area}
              <br />
              {SALON.phone}
            </address>
          </Panel>
        </div>
      </div>

      <Dialog
        open={cancelling}
        title="Cancel your booking?"
        description={`${when(booking.appointmentAt)} becomes free for someone else.${refundNote}`}
        confirmLabel="Cancel my booking"
        cancelLabel="Keep my booking"
        destructive
        isConfirming={cancel.isPending}
        onConfirm={() =>
          cancel.mutate(
            { reason: reason.trim() || undefined },
            {
              onError: (error) => setProblem(apiErrorMessage(error, "We couldn't cancel it. Try again, or call the salon.")),
              onSettled: () => setCancelling(false),
            },
          )
        }
        onCancel={() => setCancelling(false)}
      >
        <div className="mt-4">
          <Input label="Reason (optional)" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Dialog>
    </SiteContainer>
  );
}

function Reschedule({ booking, lookup, onClose }: { booking: PublicBooking; lookup: Lookup; onClose: () => void }) {
  const [time, setTime] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const reschedule = useRescheduleOwnBooking(lookup);
  const rules = usePublicBookingRules();
  return (
    <Panel title="Pick a new time">
      <p className="mb-5 text-ink-2">You keep your old time until you tap Reschedule my booking.</p>
      {problem && <p role="alert" className="mb-4 rounded-(--radius-md) bg-error-bg px-4 py-3 text-error">{problem}</p>}
      <DayAndTime
        lastDay={rules.data?.maxAdvanceDays}
        source={{ kind: "reschedule", ...lookup }}
        value={time}
        onChange={(slot) => {
          setTime(slot?.appointmentAt ?? null);
          setProblem(null);
        }}
      />
      <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
        <Button
          disabled={!time || time === booking.appointmentAt}
          loading={reschedule.isPending}
          onClick={() => {
            if (!time) return;
            reschedule.mutate(
              { appointmentAt: time },
              {
                onSuccess: onClose,
                onError: (error) => {
                  setTime(null);
                  setProblem(apiErrorMessage(error, "We couldn't reschedule it. You still have your old time."));
                },
              },
            );
          }}
        >
          Reschedule my booking
        </Button>
        <Button variant="secondary" fullWidth onClick={onClose}>Keep my old time</Button>
      </div>
    </Panel>
  );
}

const PaySchema = z.object({ payer: phoneField });
type PayFields = z.infer<typeof PaySchema>;

function Payment({ booking, lookup }: { booking: PublicBooking; lookup: Lookup }) {
  const pay = usePayOwnBooking(lookup);
  const { register, handleSubmit, formState: { errors } } = useForm<PayFields>({
    resolver: zodResolver(PaySchema),
    defaultValues: { payer: tidyPhone(lookup.phone) },
  });
  const onSubmit = ({ payer }: PayFields) => pay.mutate({ phoneNumber: toKenyanPhone(payer) ?? payer });
  const paid = booking.paymentStatus === "SUCCESS";
  const { deposit, refund } = booking;
  const isClosed = ["CANCELLED", "NO_SHOW"].includes(booking.status);
  const depositPaidKes = deposit?.isPaid ? deposit.amountKes : 0;
  const left = ["SUCCESS", "REFUNDED"].includes(booking.paymentStatus) || isClosed ? 0 : booking.priceKes - depositPaidKes;
  const dueKes = booking.amountDueKes || left;
  const what = !deposit ? "" : deposit.isPaid ? "the rest, " : "the deposit, ";

  return (
    <Panel title="Payment">
      <PanelRow label="Total">{formatKes(booking.priceKes)}</PanelRow>
      {depositPaidKes > 0 && <PanelRow label="Deposit paid">− {formatKes(depositPaidKes)}</PanelRow>}
      {paid && !isClosed && (
        <PanelRow label={booking.receiptNumber ? `Paid, M-Pesa ${booking.receiptNumber}` : "Paid"}>
          {depositPaidKes > 0 && "− "}{formatKes(booking.priceKes - depositPaidKes)}
        </PanelRow>
      )}
      {paid && isClosed && !deposit && <PanelRow label="Paid">{formatKes(booking.priceKes)}</PanelRow>}
      {booking.paymentStatus === "REFUNDED" && !refund && <PanelRow label="Refunded">{formatKes(booking.priceKes)}</PanelRow>}
      {refund && <PanelRow label={refund.isPaid ? "Refund sent" : "The salon will send back"}>{formatKes(refund.amountKes)}</PanelRow>}
      {deposit?.isKept && <p className="border-t border-line py-3 text-[0.9375rem] text-ink-2">The salon kept the deposit, because the booking was cancelled late or missed.</p>}
      <PanelRow label="Left to pay" strong>{formatKes(left)}</PanelRow>

      {booking.paymentStatus === "IN_REVIEW" && (
        <p className="mt-2 rounded-(--radius-md) bg-warning-bg px-4 py-3 text-warning">The salon is checking your payment and will contact you. Please don't pay again.</p>
      )}
      <div aria-live="polite">
        {booking.promptOpen && (
          <p className="mt-2 flex gap-3 rounded-(--radius-md) bg-petal px-4 py-3">
            <Smartphone size={22} className="shrink-0 text-plum-deep" aria-hidden="true" />
            Check your phone and enter your M-Pesa PIN. This page updates by itself.
          </p>
        )}
      </div>
      {booking.canPay && !booking.promptOpen && (
        <form
          noValidate
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        >
          {booking.paymentMessage && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-error">{booking.paymentMessage}</p>}
          {pay.error && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-error">{apiErrorMessage(pay.error, "We couldn't send the prompt. Try again.")}</p>}
          <PhoneField label="M-Pesa number" autoComplete="tel" error={errors.payer?.message} {...register("payer")} />
          <Button type="submit" loading={pay.isPending}>Pay {what}{formatKes(dueKes)}{what && ","} with M-Pesa</Button>
          {(!deposit || deposit.isPaid) && <p className="text-[0.9375rem] text-ink-2">Or pay at the salon.</p>}
        </form>
      )}
      {!booking.canPay && booking.status === "PENDING" && !deposit && <p className="mt-2 text-[0.9375rem] text-ink-2">Nothing to pay yet.</p>}
    </Panel>
  );
}
