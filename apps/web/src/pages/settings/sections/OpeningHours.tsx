import { useState } from "react";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { HoursEditor } from "@/components/HoursEditor";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { TextButton } from "@/components/ui/TextButton";
import { hoursProblem, hoursSummary, type DayHours } from "@/lib/hours";
import { apiErrorMessage } from "@/lib/apiError";
import { useUiStore } from "@/store/ui.store";
import { useBusinessHours, useUpdateBusinessHours } from "../hooks/useBusinessHours";

export function OpeningHours() {
  const { data, isLoading, error, refetch } = useBusinessHours();
  const [draft, setDraft] = useState<DayHours[] | null>(null);
  const save = useUpdateBusinessHours();
  const showToast = useUiStore((s) => s.showToast);
  const days: DayHours[] = (data ?? []).map((h) => ({ dayOfWeek: h.dayOfWeek, start: h.openTime, end: h.closeTime, open: h.isActive }));
  const problem = draft && hoursProblem(draft);

  const onSave = () => {
    if (!draft) return;
    save.mutate(
      draft.map((d) => ({ dayOfWeek: d.dayOfWeek, openTime: d.start, closeTime: d.end, isActive: d.open })),
      {
        onSuccess: () => {
          setDraft(null);
          showToast({ type: "success", message: "Opening hours saved. Bookings already made don't change." });
        },
        onError: (e) => showToast({ type: "error", message: apiErrorMessage(e, "Couldn't save the hours. Try again.") }),
      },
    );
  };

  return (
    <Panel title="Opening hours" action={days.length > 0 && <TextButton onClick={() => setDraft(days)}>Edit</TextButton>}>
      {error ? (
        <ErrorState heading="Couldn't load the hours" message="Check your connection and try again." onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton height={90} />
      ) : (
        hoursSummary(days, "Closed").map((row) => <PanelRow key={row.days} label={row.days}>{row.hours}</PanelRow>)
      )}
      {draft && (
        <BottomSheet open title="Opening hours" onClose={() => setDraft(null)}>
          <p className="mb-2 text-[0.9375rem] text-ink-2">Clients can only book inside these hours, and when a technician is working.</p>
          <HoursEditor days={draft} onChange={setDraft} closedWord="Closed" />
          {problem && <p role="alert" className="my-2 text-[0.9375rem] text-error">{problem}</p>}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Button loading={save.isPending} disabled={Boolean(problem)} onClick={onSave}>Save</Button>
            <Button variant="secondary" fullWidth onClick={() => setDraft(null)}>Cancel</Button>
          </div>
        </BottomSheet>
      )}
    </Panel>
  );
}
