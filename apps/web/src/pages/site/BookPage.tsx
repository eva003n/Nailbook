import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Link, useSearchParams } from "react-router-dom";
import { Check, ChevronLeft } from "lucide-react";
import Logo from "@/components/layout/Logo";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Input from "@/components/ui/Input";
import { PhoneField } from "@/components/ui/PhoneField";
import NailSwatch from "@/components/ui/NailSwatch";
import Skeleton from "@/components/ui/Skeleton";
import { Checkbox } from "@/components/ui/Checkbox";
import { TextArea } from "@/components/ui/TextArea";
import { DayAndTime } from "./components/DayAndTime";
import { ServicePicker } from "@/components/booking/ServicePicker";
import { SiteButtonLink, SiteContainer } from "@/components/site/SiteLayout";
import { apiErrorCode, apiErrorMessage } from "@/lib/apiError";
import { cn } from "@/lib/cn";
import { formatDateShort, formatDuration, formatKes, formatPhone, formatTime } from "@/lib/format";
import { optionalEmail, phoneField, toKenyanPhone } from "@/lib/phone";
import type { PublicBooking, PublicService, PublicTechnician } from "@/lib/schemas";
import { totals, whoCanDo } from "@/lib/services";
import { DepositStep } from "./components/DepositStep";
import { depositFor, depositState } from "./deposit";
import {
  useCreatePublicBooking, usePayOwnBooking, usePublicBooking, usePublicBookingRules, usePublicServices, usePublicTechnicians,
} from "./hooks/usePublic";
import { SALON, groupServices } from "./siteContent";

/** The last thing to check. Paying a deposit comes after it. */
const REVIEW = 5;
/** The API takes up to five services in one visit. */
const MAX_SERVICES = 5;
const NEXT_LABELS = ["Choose technician", "Choose a time", "Add your details", "Check booking"];

const DetailsSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(100),
  phone: phoneField,
  email: optionalEmail,
  notes: z.string().trim().max(500),
});
type Details = z.infer<typeof DetailsSchema>;

const when = (iso: string) => `${formatDateShort(iso)}, ${formatTime(iso)}`;

export function BookPage() {
  const [params] = useSearchParams();
  const services = usePublicServices();
  const team = usePublicTechnicians();
  const rules = usePublicBookingRules();
  const create = useCreatePublicBooking();

  const [step, setStep] = useState(1);
  const [picked, setPicked] = useState<string[]>(() => params.getAll("service"));
  const [technicianId, setTechnicianId] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  // Lives here, not in its step, so going back never loses what was typed.
  const form = useForm<Details>({
    resolver: zodResolver(DetailsSchema),
    mode: "onTouched",
    defaultValues: { name: "", phone: "", email: "", notes: "" },
  });
  const { register, formState: { errors, isValid } } = form;
  const details = form.watch();
  const [agreed, setAgreed] = useState(false);
  /** Which rules were ticked, so changed rules have to be accepted again. */
  const [acceptedVersion, setAcceptedVersion] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // A new step starts at its title, for screen readers too.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    titleRef.current?.focus({ preventScroll: true });
  }, [step, create.data?.reference]);

  // An old link may name a service that is no longer offered.
  const chosen = (services.data ?? []).filter((s) => picked.includes(s.id));
  const serviceIds = chosen.map((s) => s.id);
  const sum = totals(chosen);
  const able = whoCanDo(team.data ?? [], serviceIds);
  const technician = able.find((t) => t.id === technicianId) ?? null;
  const phone = toKenyanPhone(details.phone);
  const depositKes = rules.data?.depositsEnabled ? depositFor(sum.priceKes, rules.data.depositPercent) : 0;

  const accepted = acceptedVersion !== null && acceptedVersion === rules.data?.version;

  // After booking: watch the deposit until it is paid, or the time runs out.
  const lookup = create.data?.deposit && phone ? { reference: create.data.reference, phone } : null;
  const live = usePublicBooking(lookup);
  const pay = usePayOwnBooking(lookup ?? { reference: "", phone: "" });
  const booked = create.data && (live.data ?? create.data);
  const state = booked && depositState(booked);
  const isDone = state === "none" || state === "paid";
  // Once booked, only what the salon really asked for counts.
  const deposit = booked ? booked.deposit?.amountKes ?? 0 : depositKes;
  const stepCount = deposit > 0 ? REVIEW + 1 : REVIEW;

  const ready = [
    chosen.length > 0 && chosen.length <= MAX_SERVICES,
    able.length > 0,
    time !== null,
    isValid,
    agreed && Boolean(rules.data) && !rules.isFetching && (depositKes === 0 || accepted),
  ][step - 1];

  const submit = () => {
    if (!time || !phone) return;
    create.mutate(
      {
        name: details.name.trim(),
        phone,
        email: details.email.trim() || undefined,
        serviceIds,
        technicianId: technician?.id,
        appointmentAt: time,
        notes: details.notes.trim() || undefined,
        consent: true,
        acceptedRules: depositKes > 0 ? rules.data?.version : undefined,
      },
      {
        onError: (error) => {
          const code = apiErrorCode(error);
          if (code === "RULES_NOT_ACCEPTED") {
            setNotice("The salon has just changed its booking rules. Please read them again.");
            setAcceptedVersion(null);
            void rules.refetch();
            return;
          }
          if (code === "BOOKING_SLOT_UNAVAILABLE" || code === "INVALID_APPOINTMENT_AT") {
            setNotice("This time was just taken. Your details are saved, so just pick another time.");
            setTime(null);
            setStep(3);
            return;
          }
          setNotice(apiErrorMessage(error, "We couldn't send your booking. Check your connection and try again."));
        },
      },
    );
  };

  const next = () => {
    if (!ready) return;
    setNotice(null);
    if (step === REVIEW) submit();
    else {
      // The rules may have changed while the client was choosing.
      if (step + 1 === REVIEW) void rules.refetch();
      setStep(step + 1);
    }
  };
  const back = () => {
    setNotice(null);
    setStep(step - 1);
  };

  const done = isDone ? booked : undefined;
  const summary = { chosen, technicianName: booked?.technicianName ?? technician?.name ?? null, time: booked?.appointmentAt ?? time, sum, depositKes: deposit };
  const again = () => {
    create.reset();
    setPicked([]);
    setTechnicianId(null);
    setTime(null);
    setAgreed(false);
    setAcceptedVersion(null);
    setStep(1);
  };
  /** The deposit wasn't paid in time: keep everything except the time. */
  const pickAnotherTime = () => {
    create.reset();
    pay.reset();
    setTime(null);
    setStep(3);
  };

  const action = ((): { label: string; onClick: () => void; enabled: boolean; loading?: boolean } => {
    switch (state) {
      case undefined: {
        const label = step < REVIEW ? NEXT_LABELS[step - 1] : depositKes > 0 ? `Pay ${formatKes(depositKes)} with M-Pesa` : "Book this time";
        return { label: label ?? "", onClick: next, enabled: Boolean(ready), loading: create.isPending };
      }
      case "sent":
        return { label: "Waiting for your PIN", onClick: () => undefined, enabled: false };
      case "checking":
        return { label: "Checking payment", onClick: () => undefined, enabled: false };
      case "failed":
        return { label: "Try again", onClick: () => pay.mutate({ phoneNumber: phone ?? "" }), enabled: true, loading: pay.isPending };
      case "expired":
        return { label: "Pick another time", onClick: pickAnotherTime, enabled: true };
      case "late":
      case "none":
      case "paid":
        return { label: "Book another visit", onClick: again, enabled: true };
    }
  })();

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-ink">
      <header className="border-b border-line">
        <SiteContainer className="pt-4 pb-4">
          <div className="flex min-h-11 items-center gap-3">
            {step > 1 && !booked && (
              <button type="button" onClick={back} className="-ml-2 flex min-h-11 items-center gap-1 rounded-(--radius-md) px-2 font-semibold text-plum-deep hover:bg-petal">
                <ChevronLeft size={20} aria-hidden="true" />
                Back
              </button>
            )}
            <Link to="/" aria-label={`${SALON.name} home`}><Logo size={24} /></Link>
            <span className="ml-auto text-[0.9375rem] text-ink-2">{done ? "Done" : `Step ${booked ? stepCount : step} of ${stepCount}`}</span>
          </div>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {Array.from({ length: stepCount }, (_, i) => <span key={i} className={cn("h-1 flex-1 rounded-full", booked || i < step ? "bg-plum-strong" : "bg-petal")} />)}
          </div>
        </SiteContainer>
      </header>

      <SiteContainer className="grid flex-1 content-start items-start gap-10 pt-7 pb-44 md:pt-9 lg:grid-cols-[1fr_340px] lg:gap-14 lg:pb-16">
        <main className="min-w-0">
          {notice && <p role="alert" className="mb-6 rounded-(--radius-lg) bg-warning-bg px-5 py-4 font-semibold text-warning">{notice}</p>}
          {done ? (
            <Done booking={done} titleRef={titleRef} />
          ) : booked && phone && state && state !== "none" && state !== "paid" ? (
            <DepositStep
              state={state}
              booking={booked}
              phone={phone}
              holdMinutes={rules.data?.holdMinutes}
              problem={pay.error ? apiErrorMessage(pay.error, "We couldn't send the prompt. Try again.") : null}
              titleRef={titleRef}
            />
          ) : (
            <>
              {step === 1 && (
                <Step titleRef={titleRef} title="What would you like?" hint={chosen.length > MAX_SERVICES ? `Pick up to ${MAX_SERVICES} for one visit.` : "Pick one or more."}>
                  {services.isError ? (
                    <ErrorState heading="We couldn't load our services" message="Check your connection and try again." onRetry={() => void services.refetch()} />
                  ) : services.isLoading ? (
                    <Skeleton height={420} />
                  ) : (
                    groupServices(services.data ?? []).map((g) => (
                      <section key={g.category} className="mb-7" aria-labelledby={`group-${g.category}`}>
                        <h2 id={`group-${g.category}`} className="mb-3 flex items-center gap-2 font-semibold">
                          <NailSwatch color={g.color} width={12} height={17} />
                          {g.label}
                        </h2>
                        <ServicePicker
                          services={g.services}
                          selected={picked}
                          onToggle={(id) => {
                            setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
                            setTime(null);
                          }}
                        />
                      </section>
                    ))
                  )}
                </Step>
              )}
              {step === 2 && (
                <Step titleRef={titleRef} title="Who would you like?" hint="“Anyone available” gives you the most times.">
                  {team.isError ? (
                    <ErrorState heading="We couldn't load our technicians" message="Check your connection and try again." onRetry={() => void team.refetch()} />
                  ) : team.isLoading ? (
                    <Skeleton height={180} />
                  ) : able.length === 0 ? (
                    <p className="rounded-(--radius-lg) bg-petal p-5">Nobody does all of these in one visit. Go back and pick fewer services, then make a second booking.</p>
                  ) : (
                    <TechnicianChoice
                      team={able}
                      services={services.data ?? []}
                      value={technician?.id ?? null}
                      onChange={(id) => {
                        setTechnicianId(id);
                        setTime(null);
                      }}
                    />
                  )}
                </Step>
              )}
              {step === 3 && (
                <Step titleRef={titleRef} title="Pick a time" hint={`You'll need about ${formatDuration(sum.minutes)}.`}>
                  <DayAndTime lastDay={rules.data?.maxAdvanceDays} source={{ kind: "new", serviceIds, technicianId: technician?.id }} value={time} onChange={(slot) => setTime(slot?.appointmentAt ?? null)} />
                </Step>
              )}
              {step === 4 && (
                <Step titleRef={titleRef} title="Your details" hint="No account or password needed.">
                  <form
                    className="flex flex-col gap-5"
                    noValidate
                    onSubmit={(e) => void form.handleSubmit(next)(e)}
                  >
                    <Input label="Name" autoComplete="name" maxLength={100} error={errors.name?.message} {...register("name")} />
                    <div>
                      <PhoneField
                        label="Phone number"
                        autoComplete="tel"
                        error={errors.phone?.message}
                        {...register("phone")}
                      />
                      <p className="mt-1.5 text-sm text-ink-2">For SMS about your booking and the M-Pesa prompt.</p>
                    </div>
                    <div>
                      <Input label="Email (optional)" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
                      <p className="mt-1.5 text-sm text-ink-2">Add it to get your confirmation in writing.</p>
                    </div>
                    <TextArea label="Anything we should know? (optional)" maxLength={500} {...register("notes")} />
                    <button type="submit" className="sr-only" tabIndex={-1}>Continue</button>
                  </form>
                </Step>
              )}
              {step === 5 && time && phone && (
                <Step titleRef={titleRef} title="Check your booking">
                  <div className="rounded-(--radius-panel) bg-ground p-5 text-on-ground lg:hidden">
                    <p className="font-display text-2xl font-bold">{when(time)}</p>
                    <p className="text-on-ground-2">{formatDuration(sum.minutes)} with {technician?.name ?? "anyone available"}</p>
                  </div>
                  <dl className="mt-2">
                    {chosen.map((s) => <Row key={s.id} label={s.name}>{formatKes(s.priceKes)}</Row>)}
                    <Row label="Total" strong={depositKes === 0}>{formatKes(sum.priceKes)}</Row>
                    {depositKes > 0 && (
                      <>
                        <Row label="Deposit to pay now" strong>{formatKes(depositKes)}</Row>
                        <Row label="Left to pay at the salon">{formatKes(sum.priceKes - depositKes)}</Row>
                      </>
                    )}
                    <Row label="Name">{details.name.trim()}</Row>
                    <Row label="Phone">{formatPhone(phone)}</Row>
                    {details.email.trim() && <Row label="Email">{details.email.trim()}</Row>}
                  </dl>
                  {rules.isLoadingError ? (
                    <ErrorState heading="We couldn't load the booking rules" message="Check your connection and try again." onRetry={() => void rules.refetch()} />
                  ) : !rules.data ? (
                    <Skeleton height={140} className="my-5" />
                  ) : depositKes > 0 ? (
                    <>
                      <div className="mt-5 mb-2 rounded-(--radius-lg) bg-petal p-5">
                        <p className="font-semibold">Before you pay</p>
                        <ul className="mt-1.5 flex list-disc flex-col gap-1.5 pl-5 leading-relaxed">
                          {rules.data.text.map((line) => <li key={line}>{line}</li>)}
                          <li>We wait 15 minutes if you're late.</li>
                        </ul>
                      </div>
                      <Checkbox checked={accepted} onChange={(on) => setAcceptedVersion(on ? rules.data.version : null)}>I accept these rules</Checkbox>
                    </>
                  ) : (
                    <div className="my-5 rounded-(--radius-lg) bg-petal p-5">
                      <p className="font-semibold">Nothing to pay now</p>
                      <p className="mt-1 leading-relaxed">
                        The salon checks your booking first. After that you can pay with M-Pesa on My booking, or at the salon. You can reschedule or cancel it there too.
                        We wait 15 minutes if you're late.
                      </p>
                    </div>
                  )}
                  <Checkbox checked={agreed} onChange={setAgreed}>The salon may keep these details for my booking and send me SMS updates and reminders about it.</Checkbox>
                </Step>
              )}
            </>
          )}
        </main>

        <aside aria-label="Your booking" className="sticky top-6 hidden rounded-(--radius-xl) bg-ground p-6 text-on-ground lg:block">
          <h2 className="mb-4 font-display text-[1.375rem] font-semibold">Your booking</h2>
          <Summary {...summary} />
          <Button
            className={cn("mt-5", action.enabled ? "bg-white text-ground hover:bg-[#f5e9f0]" : "bg-ground-2 text-on-ground-2 opacity-100 hover:bg-ground-2")}
            size="lg"
            disabled={!action.enabled}
            loading={action.loading}
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        </aside>
      </SiteContainer>

      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:hidden">
        <div className="mx-auto max-w-160">
          {!booked && (
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <span className="truncate text-[0.9375rem] text-ink-2">
                {time ? when(time) : chosen.length === 0 ? "Nothing chosen yet" : `${chosen.length === 1 ? chosen[0]?.name : `${chosen.length} services`}, ${formatDuration(sum.minutes)}`}
              </span>
              <strong className="shrink-0 font-display text-xl">{formatKes(sum.priceKes)}</strong>
            </div>
          )}
          <Button size="lg" disabled={!action.enabled} loading={action.loading} onClick={action.onClick}>{action.label}</Button>
        </div>
      </div>
    </div>
  );
}

interface StepProps {
  title: string;
  hint?: string;
  titleRef: React.RefObject<HTMLHeadingElement | null>;
  children: React.ReactNode;
}

function Step({ title, hint, titleRef, children }: StepProps) {
  return (
    <>
      <h1 ref={titleRef} tabIndex={-1} className="font-display text-[1.875rem] leading-tight font-bold tracking-[-0.03em] outline-none md:text-[2.25rem]">{title}</h1>
      <p className="mt-1.5 mb-6 text-ink-2">{hint}</p>
      {children}
    </>
  );
}

function Row({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4 border-b border-line py-3", strong && "text-lg font-bold")}>
      <dt>{label}</dt>
      <dd className="min-w-0 text-right break-words">{children}</dd>
    </div>
  );
}

interface SummaryProps {
  chosen: PublicService[];
  technicianName: string | null;
  time: string | null;
  sum: { minutes: number; priceKes: number };
  depositKes: number;
}

function Summary({ chosen, technicianName, time, sum, depositKes }: SummaryProps) {
  const row = "flex justify-between gap-4 py-1.5 text-[0.9375rem]";
  return (
    <dl>
      {chosen.map((s) => (
        <div key={s.id} className={row}>
          <dt>{s.name}</dt>
          <dd className="whitespace-nowrap">{formatKes(s.priceKes)}</dd>
        </div>
      ))}
      <div className="mt-2 border-t border-ground-line pt-2">
        <div className={row}><dt className="text-on-ground-2">When</dt><dd>{time ? when(time) : "Not chosen yet"}</dd></div>
        <div className={row}><dt className="text-on-ground-2">With</dt><dd>{technicianName ?? "Anyone available"}</dd></div>
        <div className={row}><dt className="text-on-ground-2">Time needed</dt><dd>{sum.minutes ? formatDuration(sum.minutes) : "Not known yet"}</dd></div>
      </div>
      <div className="mt-2 flex items-baseline justify-between border-t border-ground-line pt-4">
        <dt>Total</dt>
        <dd className="font-display text-[1.75rem] font-bold">{formatKes(sum.priceKes)}</dd>
      </div>
      {depositKes > 0 && sum.priceKes > 0 && (
        <div className={row}><dt className="text-on-ground-2">Deposit to book</dt><dd>{formatKes(depositKes)}</dd></div>
      )}
    </dl>
  );
}

interface TechnicianChoiceProps {
  team: PublicTechnician[];
  services: PublicService[];
  value: string | null;
  onChange: (id: string | null) => void;
}

function TechnicianChoice({ team, services, value, onChange }: TechnicianChoiceProps) {
  const does = (t: PublicTechnician) => {
    const groups = groupServices(services.filter((s) => t.serviceIds.includes(s.id))).map((g) => g.label);
    return groups.join(", ");
  };
  const options = [
    { id: null, name: "Anyone available", hint: "Most free times" },
    ...team.map((t) => ({ id: t.id, name: t.name, hint: does(t) })),
  ];
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <li key={o.id ?? "anyone"}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.id)}
              className={cn(
                "flex w-full items-center gap-3.5 rounded-(--radius-lg) border p-4 text-left transition-colors",
                on ? "border-plum-strong bg-petal ring-1 ring-plum-strong" : "border-border-strong/60 bg-surface hover:border-border-strong",
              )}
            >
              {o.id ? (
                <Avatar name={o.name} />
              ) : (
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-t-full rounded-b bg-ground font-bold text-on-ground">?</span>
              )}
              <span>
                <span className="block font-semibold">{o.name}</span>
                <span className="block text-[0.9375rem] text-ink-2">{o.hint}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Done({ booking, titleRef }: { booking: PublicBooking; titleRef: React.RefObject<HTMLHeadingElement | null> }) {
  return (
    <section aria-labelledby="done" className="flex flex-col items-center text-center">
      <span aria-hidden="true" className="flex h-29 w-21 items-center justify-center rounded-t-full rounded-b bg-success-bg text-success"><Check size={36} strokeWidth={3} /></span>
      <h1 id="done" ref={titleRef} tabIndex={-1} className="mt-5 font-display text-[2.125rem] font-bold tracking-[-0.03em] outline-none">{booking.deposit ? "Deposit paid" : "Your time is kept"}</h1>
      <p className="mt-1.5 mb-4 max-w-80 text-ink-2">
        {booking.deposit && "Your time is kept. "}
        {booking.status === "PENDING" ? "The salon will now check your booking." : "Your booking is confirmed. See you soon."}
      </p>
      <Badge kind="booking" status={booking.status} />
      <dl className="mt-6 w-full rounded-(--radius-lg) bg-petal p-5 text-left">
        {[
          ["Booking reference", booking.reference],
          ["When", when(booking.appointmentAt)],
          ["Technician", booking.technicianName ?? "Anyone available"],
          ["Total", formatKes(booking.priceKes)],
          ...(booking.deposit
            ? [["Deposit paid", formatKes(booking.deposit.amountKes)], ["Left to pay at the salon", formatKes(booking.priceKes - booking.deposit.amountKes)]]
            : []),
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-1.5">
            <dt className="text-ink-2">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 w-full text-left text-[0.9375rem] leading-relaxed text-ink-2">
        Save your reference. With your phone number it opens My booking, where you can pay, reschedule or cancel.
        {" "}
        {booking.status === "PENDING" ? `We'll text you when the salon approves it${booking.hasEmail ? ", with a copy by email," : ""} and remind you` : "We'll text you a reminder"} before your visit.
        {booking.deposit && booking.status === "PENDING" && " If the salon can't take you, you get your deposit back."}
      </p>
      <SiteButtonLink to={`/my-booking?ref=${encodeURIComponent(booking.reference)}`} variant="secondary" className="mt-5 self-start">Open my booking</SiteButtonLink>
    </section>
  );
}
