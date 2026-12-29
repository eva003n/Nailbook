import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import Toggle from "@/components/ui/Toggle";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { TextLink } from "@/components/ui/TextButton";
import { useOnline } from "@/hooks/useOnline";
import { useSalonRules, useSaveSalonRules } from "@/hooks/useSalonRules";
import { apiErrorMessage } from "@/lib/apiError";
import { formatDuration, plural } from "@/lib/format";
import { useUiStore } from "@/store/ui.store";

export function BookingRules() {
  const { data: rules, error, refetch } = useSalonRules();
  const save = useSaveSalonRules();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  return (
    <Panel title="Booking rules" action={rules && <TextLink to="/admin/settings/rules" label="Edit the booking rules">Edit</TextLink>}>
      {error ? (
        <ErrorState heading="Couldn't load the rules" message="Check your connection and try again." onRetry={() => void refetch()} />
      ) : !rules ? (
        <Skeleton height={300} />
      ) : (
        <>
          <PanelRow label="Deposit">{rules.depositsEnabled ? `${rules.depositPercent}%` : "Off"}</PanelRow>
          {rules.depositsEnabled && (
            <>
              <PanelRow label="Time to pay it">{plural(rules.holdMinutes, "minute")}</PanelRow>
              <PanelRow label="Free cancellation">Until {plural(rules.freeCancelHours, "hour")} before</PanelRow>
            </>
          )}
          <PanelRow label="Late arrival">15 minutes' grace</PanelRow>
          <PanelRow label="Shortest notice">{formatDuration(rules.minimumNoticeMinutes)}</PanelRow>
          <PanelRow label="Bookings open">{plural(rules.maxAdvanceDays, "day")} ahead</PanelRow>
          <PanelRow label="Pedicure chairs">{rules.pedicureChairs ?? "No limit"}</PanelRow>
          {rules.depositsEnabled && (
            <PanelRow label={<>Approve automatically<span className="block text-sm text-ink-2">A paid deposit confirms the booking</span></>}>
              <Toggle
                checked={rules.autoApprove}
                ariaLabel="Approve automatically"
                disabled={save.isPending || !isOnline}
                onChange={(autoApprove) =>
                  save.mutate({ autoApprove }, { onError: (e) => showToast({ type: "error", message: apiErrorMessage(e, "Couldn't save. Try again.") }) })
                }
              />
            </PanelRow>
          )}
        </>
      )}
    </Panel>
  );
}
