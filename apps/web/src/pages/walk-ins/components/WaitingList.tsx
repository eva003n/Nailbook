import { useCallback, useState } from "react";
import { InChairPanel } from "@/components/InChairPanel";
import { LateClientActions, lateAdvice } from "@/components/LateClientActions";
import { ReasonSheet } from "@/components/ReasonSheet";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import { Panel } from "@/components/ui/Panel";
import Skeleton from "@/components/ui/Skeleton";
import { TextButton } from "@/components/ui/TextButton";
import { useNow } from "@/hooks/useNow";
import { useOnline } from "@/hooks/useOnline";
import { useCalendarDay } from "@/hooks/useTechnicians";
import { useMarkLeft, useSendTurnSms, useStartWaiting, useWalkIns, type LeftReason } from "@/hooks/useWalkIns";
import { apiErrorMessage } from "@/lib/apiError";
import { lateClients } from "@/lib/day";
import { firstName, formatKes, formatTime, plural } from "@/lib/format";
import type { WaitingPerson } from "@/lib/schemas";
import { nairobiDay } from "@/lib/time";
import { useUiStore } from "@/store/ui.store";
import { inHowLong, turnWords } from "../words";

/** After this, the app suggests marking them as left. It never does it by itself (FR-WK-10). */
const NO_ANSWER_MINUTES = 10;

const minutesSince = (at: string, now: Date) => Math.max(0, Math.floor((now.getTime() - Date.parse(at)) / 60_000));

const LEFT_REASONS: { value: LeftReason; label: string }[] = [
  { value: "NO_ANSWER", label: "No answer" },
  { value: "TOO_LONG", label: "The wait was too long" },
  { value: "OTHER", label: "Another reason" },
];

const SMS_FAILED = ["FAILED", "DEAD_LETTER"];

/** Whose turn it is, who is still waiting, and what is happening in the salon. */
export function WaitingList() {
  const now = useNow();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const { data, error, refetch } = useWalkIns();
  const { data: day } = useCalendarDay(nairobiDay(now));
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const stopLeaving = useCallback(() => setLeavingId(null), []);
  const start = useStartWaiting();
  const markLeft = useMarkLeft();
  const sms = useSendTurnSms();

  const late = day ? lateClients(day, now) : [];
  const waiting = data?.waiting ?? [];
  const leaving = waiting.find((p) => p.id === leavingId);

  const result = (done: string, after?: () => void) => ({
    onSuccess: () => {
      showToast({ type: "success", message: done });
      after?.();
    },
    onError: (failure: unknown) => showToast({ type: "error", message: apiErrorMessage(failure, "That didn't work. Check your connection and try again.") }),
  });

  const turnCard = (person: WaitingPerson, turn: NonNullable<WaitingPerson["turn"]>, place: number) => {
    const called = person.calledAt ? minutesSince(person.calledAt, now) : 0;
    const free = turn.freeUntil ? (turn.freeUntil.closes ? "until closing" : `until ${formatTime(turn.freeUntil.at)}`) : "now";
    return (
      <div className="rounded-(--radius-lg) bg-petal p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold">{place}. It's {person.name ? `${person.name}'s` : "their"} turn</h3>
          {person.calledAt && <Badge variant="warning">Called {formatTime(person.calledAt)}</Badge>}
        </div>
        <p className="mt-1.5">
          {person.services.map((s) => s.name).join(", ")}, {formatKes(person.priceKes)}. {turn.technicianName} is free {free}.
        </p>
        {called >= NO_ANSWER_MINUTES && <p className="mt-1.5 font-semibold text-warning">No start after {called} minutes. If they don't answer, mark them as left.</p>}
        {person.sms && SMS_FAILED.includes(person.sms) && <p className="mt-1.5 text-error">The SMS couldn't be sent. Call out their name.</p>}
        <div className="mt-3.5 flex flex-wrap gap-2">
          <Button
            className="flex-[1_1_180px]"
            loading={start.isPending && start.variables === person.id}
            disabled={!isOnline || start.isPending}
            onClick={() => start.mutate(person.id, result(`${turn.technicianName} has started ${person.name ?? "the visit"}.`))}
          >
            Start with {turn.technicianName}
          </Button>
          {person.hasPhone && (
            <Button
              variant="secondary"
              className="flex-[1_1_100px]"
              loading={sms.isPending && sms.variables === person.id}
              disabled={!isOnline || person.sms !== null}
              onClick={() => sms.mutate(person.id, result("They get an SMS that it's their turn."))}
            >
              {person.sms === null ? "Send SMS" : SMS_FAILED.includes(person.sms) ? "Not sent" : "SMS sent"}
            </Button>
          )}
          <Button variant="secondary" className="flex-[1_1_100px]" disabled={!isOnline} onClick={() => setLeavingId(person.id)}>They left</Button>
        </div>
      </div>
    );
  };

  return (
    <>
      {late.map((client) => {
        const { entry, technician, minutes } = client;
        return (
          <section
            key={entry.id}
            aria-label={`${entry.booking.customer.name} is late`}
            className="flex flex-wrap items-center gap-3 rounded-(--radius-panel) bg-warning-bg px-5 py-4 text-warning"
          >
            <p className="flex-[1_1_240px]">
              <strong>{firstName(entry.booking.customer.name)} is {minutes} minutes late for {technician.name}.</strong> {lateAdvice(client)}
            </p>
            <LateClientActions late={client} />
          </section>
        );
      })}

      <div className="grid items-start gap-5 md:grid-cols-[1.35fr_1fr] lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Waiting list" action={waiting.length > 0 && <Badge>{waiting.length} waiting</Badge>}>
          {error && !data ? (
            <ErrorState heading="Couldn't load the waiting list" message="Check your connection and try again." onRetry={() => void refetch()} />
          ) : !data ? (
            <Skeleton height={160} />
          ) : waiting.length === 0 ? (
            <p className="border-t border-line pt-4 text-[0.9375rem] text-ink-2">Nobody is waiting.</p>
          ) : (
            <ol className="flex flex-col">
              {waiting.map((person, i) => (
                <li key={person.id}>
                  {person.turn?.isNow ? (
                    <div className="py-1">{turnCard(person, person.turn, i + 1)}</div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 border-t border-line py-3">
                      <span className="min-w-0">
                        <span className="block font-semibold">{i + 1}. {person.name ?? "No name given"}</span>
                        <span className="block text-[0.9375rem] text-ink-2">
                          {person.services.map((s) => s.name).join(", ")}. {turnWords(person).replace(/^./, (c) => c.toUpperCase())}
                          {person.turn && inHowLong(person.turn.start, now) ? `, ${inHowLong(person.turn.start, now)}` : ""}
                        </span>
                      </span>
                      <TextButton className="shrink-0" aria-label={`${person.name ?? `Number ${i + 1}`} left`} disabled={!isOnline} onClick={() => setLeavingId(person.id)}>They left</TextButton>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {waiting.length > 0 && late.map(({ entry, technician }) => (
            <p key={entry.id} className="mt-1.5 text-[0.9375rem] text-ink-2">
              {technician.name}'s chair isn't counted while {firstName(entry.booking.customer.name)} may still come.
            </p>
          ))}
        </Panel>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Walk-ins today">
            <dl className="grid grid-cols-4 gap-3">
              {([["Came", data?.counts.came], ["Served", data?.counts.served], ["Waiting", data?.counts.waiting], ["Left", data?.counts.left]] as const).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[0.9375rem] text-ink-2">{label}</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums">{value ?? "–"}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <InChairPanel day={day} now={now} />
        </div>
      </div>

      {leaving && (
        <ReasonSheet<LeftReason>
          title={`Did ${leaving.name ?? "they"} leave?`}
          description={
            leaving.calledAt
              ? `Called at ${formatTime(leaving.calledAt)}, ${minutesSince(leaving.calledAt, now) === 0 ? "just now" : `${plural(minutesSince(leaving.calledAt, now), "minute")} ago`}.${leaving.turn ? ` ${leaving.turn.technicianName} is free.` : ""}`
              : `Waiting since ${formatTime(leaving.cameAt)}.`
          }
          question="What happened?"
          options={LEFT_REASONS}
          initial={leaving.calledAt ? "NO_ANSWER" : "TOO_LONG"}
          confirmLabel="Mark as left"
          cancelLabel="Keep their place"
          isConfirming={markLeft.isPending}
          disabled={!isOnline}
          onConfirm={(reason) => markLeft.mutate({ id: leaving.id, reason }, result("Marked as left.", stopLeaving))}
          onClose={stopLeaving}
        />
      )}
    </>
  );
}
