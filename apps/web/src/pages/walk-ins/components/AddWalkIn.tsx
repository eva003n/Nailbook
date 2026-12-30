import { useCallback, useState } from "react";
import { ReasonSheet } from "@/components/ReasonSheet";
import { ServicePicker } from "@/components/booking/ServicePicker";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import ErrorState from "@/components/ui/ErrorState";
import Input from "@/components/ui/Input";
import { Panel } from "@/components/ui/Panel";
import { RadioCards } from "@/components/ui/RadioCards";
import Skeleton from "@/components/ui/Skeleton";
import { useNow } from "@/hooks/useNow";
import { useOnline } from "@/hooks/useOnline";
import { useServices } from "@/hooks/useServices";
import { useAddWalkIn, useDidNotStay, useStartNewWalkIn, useWalkInOptions, useWalkIns, type LeftReason, type WhyOther } from "@/hooks/useWalkIns";
import { apiErrorMessage } from "@/lib/apiError";
import { cn } from "@/lib/cn";
import { formatDuration, formatTime } from "@/lib/format";
import { toKenyanPhone } from "@/lib/phone";
import type { WalkInTechnician } from "@/lib/schemas";
import { useUiStore } from "@/store/ui.store";
import { answerFor, freeWords, turnWords, type Answer } from "../words";

const TONES: Record<Answer["tone"], string> = { good: "bg-success-bg text-success", wait: "bg-warning-bg text-warning", none: "bg-petal text-ink" };

const STAYED_REASONS: { value: LeftReason; label: string }[] = [
  { value: "TOO_LONG", label: "The wait was too long" },
  { value: "OTHER", label: "Another reason" },
];

interface Choice {
  technicianId: string;
  why: WhyOther;
}

/** Services first, then who is free, then the client's details if they offer them. */
export function AddWalkIn({ onDone }: { onDone: () => void }) {
  const now = useNow();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const services = useServices();
  const list = useWalkIns();

  const [picked, setPicked] = useState<string[]>([]);
  const [hasOldSet, setHasOldSet] = useState(false);
  const [removalId, setRemovalId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  /** The technician staff tapped, until they say why */
  const [asking, setAsking] = useState<WalkInTechnician | null>(null);
  const [leaving, setLeaving] = useState(false);
  const stopAsking = useCallback(() => setAsking(null), []);
  const stopLeaving = useCallback(() => setLeaving(false), []);

  const all = services.data ?? [];
  const removals = all.filter((s) => s.category === "REMOVAL");
  const removal = removals.find((s) => s.id === removalId) ?? removals[0];
  // An old set comes off first.
  const serviceIds = picked.length > 0 && hasOldSet && removal ? [removal.id, ...picked] : picked;
  const { data: options, error, refetch } = useWalkInOptions(serviceIds);

  const add = useAddWalkIn();
  const start = useStartNewWalkIn();
  const didNotStay = useDidNotStay();
  const isBusy = add.isPending || start.isPending;

  const suggested = options?.technicians.find((t) => t.id === options.suggestedId);
  const other = options?.technicians.find((t) => t.id === choice?.technicianId && t.id !== options.suggestedId && t.start);
  const chosen = other ?? suggested;
  const waiting = list.data?.waiting ?? [];
  const who = name.trim();
  const answer = options && answerFor(options, chosen, waiting, who, now);

  const fullPhone = toKenyanPhone(phone);
  const badPhone = phone.trim() !== "" && !fullPhone;
  const canSave = who !== "" && fullPhone !== null;

  const changeServices = (change: () => void) => {
    change();
    setChoice(null);
  };

  const input = () => ({
    serviceIds,
    ...(who ? { name: who } : {}),
    ...(fullPhone ? { phone: fullPhone } : {}),
    save: agreed && canSave,
    ...(other && choice ? { technicianId: other.id, why: choice.why } : {}),
  });

  const result = (done: string) => ({
    onSuccess: () => {
      showToast({ type: "success", message: done });
      onDone();
    },
    onError: (failure: unknown) => showToast({ type: "error", message: apiErrorMessage(failure, "That didn't work. Check your connection and try again.") }),
  });

  const blocked = !isOnline || badPhone || isBusy || !chosen?.start;
  const onStart = () => chosen && start.mutate({ ...input(), technicianId: chosen.id }, result(`${chosen.name} has started ${who || "the visit"}.`));
  const onWait = () => add.mutate(input(), result(`${who || "They"} ${who ? "is" : "are"} on the waiting list.`));

  return (
    <div className="grid items-start gap-5 md:grid-cols-[1.35fr_1fr] lg:grid-cols-[1.5fr_1fr]">
      <div className="flex min-w-0 flex-col gap-5">
        <Panel title="What would they like?">
          {services.isError && !services.data ? (
            <ErrorState heading="Couldn't load services" message="Check your connection and try again." onRetry={() => void services.refetch()} />
          ) : services.isLoading ? (
            <Skeleton height={220} />
          ) : (
            <>
              <ServicePicker
                compact
                services={all.filter((s) => s.category !== "REMOVAL")}
                selected={picked}
                onToggle={(id) => changeServices(() => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])))}
              />
              {removals.length > 0 && (
                <div className="mt-4 flex flex-col gap-4">
                  <RadioCards
                    label="Is there an old set to remove?"
                    className="grid-cols-2"
                    options={[{ value: "no", label: "No" }, { value: "yes", label: "Yes" }]}
                    value={hasOldSet ? "yes" : "no"}
                    onChange={(value) => changeServices(() => setHasOldSet(value === "yes"))}
                  />
                  {hasOldSet && removal && removals.length > 1 && (
                    <RadioCards
                      label="Which removal?"
                      options={removals.map((s) => ({ value: s.id, label: s.name, hint: formatDuration(s.durationMinutes) }))}
                      value={removal.id}
                      onChange={(id) => changeServices(() => setRemovalId(id))}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </Panel>

        <Panel title="Who is free?" action={options && <Badge>{formatDuration(options.minutes)}, plus clean-up</Badge>}>
          <div aria-live="polite">
            {serviceIds.length === 0 ? (
              <p className="text-[0.9375rem] text-ink-2">Choose what they would like first. The services decide the wait.</p>
            ) : error && !options ? (
              <ErrorState heading="Couldn't work out who is free" message={apiErrorMessage(error, "Check your connection and try again.")} onRetry={() => void refetch()} />
            ) : !answer || !options ? (
              <Skeleton height={150} />
            ) : (
              <p className={cn("rounded-(--radius-md) px-4 py-3", TONES[answer.tone])}>
                <strong>{answer.lead}</strong> {answer.rest}
              </p>
            )}
          </div>
          {options && (
            <ul className="mt-2">
              {[...options.technicians]
                .sort((a, b) => Number(b.id === options.suggestedId) - Number(a.id === options.suggestedId) || (a.start ?? "9").localeCompare(b.start ?? "9"))
                .map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
                    <span className="min-w-0">
                      <span className="block font-semibold">{t.name}</span>
                      <span className="block text-[0.9375rem] text-ink-2">{freeWords(t, now)}</span>
                    </span>
                    {!t.start ? (
                      <Badge>No time today</Badge>
                    ) : other?.id === t.id ? (
                      <Badge variant="success">Chosen</Badge>
                    ) : t.id === options.suggestedId ? (
                      other ? (
                        <Button variant="secondary" aria-label={`Go back to ${t.name}`} onClick={() => setChoice(null)}>{t.canStartNow ? "Now" : formatTime(t.start)}</Button>
                      ) : (
                        <Badge variant="success">{t.canStartNow ? "Suggested" : "Soonest"}</Badge>
                      )
                    ) : (
                      <Button variant="secondary" aria-label={`Choose ${t.name}, ${t.canStartNow ? "now" : formatTime(t.start)}`} onClick={() => setAsking(t)}>
                        {t.canStartNow ? "Now" : formatTime(t.start)}
                      </Button>
                    )}
                  </li>
                ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <Panel title="Client">
          <div className="flex flex-col gap-3.5">
            <Input label="Name, if they offer it" autoComplete="off" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            <div>
              <Input
                label="Phone (optional)"
                type="tel"
                autoComplete="off"
                value={phone}
                error={badPhone && phone.replace(/\D/g, "").length >= 9 ? "Enter a Kenyan mobile number, like 0712 345 678" : undefined}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="mt-1.5 text-sm text-ink-2">For one SMS when it's their turn. Removed tonight unless they agree below.</p>
            </div>
            <Checkbox checked={agreed && canSave} disabled={!canSave} onChange={setAgreed}>
              They agree to be saved as a client
              {!canSave && <span className="block text-sm text-ink-2">Needs a name and phone number</span>}
            </Checkbox>
          </div>
          <div className="mt-3.5 flex flex-col gap-2">
            {chosen?.canStartNow && <Button loading={start.isPending} disabled={blocked} onClick={onStart}>Start now with {chosen.name}</Button>}
            <Button variant={chosen?.canStartNow ? "secondary" : "primary"} fullWidth loading={add.isPending} disabled={blocked} onClick={onWait}>Add to the waiting list</Button>
            <Button variant="secondary" fullWidth disabled={!isOnline || isBusy || serviceIds.length === 0} onClick={() => setLeaving(true)}>They didn't stay</Button>
          </div>
        </Panel>

        {waiting.length > 0 && (
          <Panel title="Waiting list" action={<Badge>{waiting.length} waiting</Badge>} className="hidden md:block">
            <ol>
              {waiting.map((person, i) => (
                <li key={person.id} className="border-t border-line py-2.5">
                  <span className="block font-semibold">{i + 1}. {person.name ?? "No name given"}</span>
                  <span className="block text-[0.9375rem] text-ink-2">{person.services.map((s) => s.name).join(", ")}, {turnWords(person)}</span>
                  <span className="block text-sm text-ink-2">Waiting since {formatTime(person.cameAt)}</span>
                </li>
              ))}
            </ol>
          </Panel>
        )}
      </div>

      {asking?.start && suggested?.start && (
        <ReasonSheet<WhyOther>
          title={`Why not ${suggested.name}?`}
          description={`${asking.name} can start ${who || "them"} ${asking.canStartNow ? "now" : `at ${formatTime(asking.start)}`}. ${suggested.name} could start ${suggested.canStartNow ? "now" : `at ${formatTime(suggested.start)}`}.`}
          question="Why?"
          options={[
            { value: "ASKED_FOR", label: `${who || "The client"} asked for ${asking.name}` },
            { value: "COULD_NOT", label: `${suggested.name} can't do it` },
            { value: "OTHER", label: "Another reason" },
          ]}
          initial="ASKED_FOR"
          confirmLabel={`Choose ${asking.name}`}
          cancelLabel={`Go back to ${suggested.name}`}
          onConfirm={(why) => {
            setChoice({ technicianId: asking.id, why });
            stopAsking();
          }}
          onClose={stopAsking}
        />
      )}
      {leaving && (
        <ReasonSheet<LeftReason>
          title="They didn't stay?"
          description="They are counted, so you can see how much work is lost. Nothing about them is kept."
          question="What happened?"
          options={STAYED_REASONS}
          initial="TOO_LONG"
          confirmLabel="Count them"
          cancelLabel="Go back"
          isConfirming={didNotStay.isPending}
          disabled={!isOnline}
          onConfirm={(reason) => didNotStay.mutate({ serviceIds, reason }, result("Counted as left."))}
          onClose={stopLeaving}
        />
      )}
    </div>
  );
}
