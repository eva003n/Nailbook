import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Navigate, useNavigate } from "react-router-dom";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import Toggle from "@/components/ui/Toggle";
import { Panel } from "@/components/ui/Panel";
import { useOnline } from "@/hooks/useOnline";
import { useSalonRules, useSaveSalonRules } from "@/hooks/useSalonRules";
import { apiErrorMessage } from "@/lib/apiError";
import type { SalonRules } from "@/lib/schemas";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";

/** A whole number typed into a field. The limits are the API's. */
const whole = (min: number, max: number) =>
  z.string().trim().refine((v) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max, `Enter a number from ${min} to ${max}`);

const RulesSchema = z.object({
  depositsEnabled: z.boolean(),
  autoApprove: z.boolean(),
  depositPercent: whole(1, 100),
  holdMinutes: whole(5, 120),
  freeCancelHours: whole(0, 168),
  noticeHours: z.string().trim().refine((v) => /^\d+(\.5)?$/.test(v) && Number(v) <= 168, "Enter hours from 0 to 168, like 2 or 1.5"),
  maxAdvanceDays: whole(1, 365),
  cleanUpMinutes: whole(0, 120).refine((v) => Number(v) % 5 === 0, "Use steps of 5 minutes"),
  pedicureChairs: z.union([z.literal(""), whole(1, 50)]),
  leaveDaysPerYear: whole(0, 366),
});
type RulesFields = z.infer<typeof RulesSchema>;

/** Deposits, cancelling, booking limits and leave. Owner only. */
export function BookingRulesPage() {
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  const { data, error, isFetchedAfterMount, refetch } = useSalonRules(true);
  if (!isOwner) return <Navigate to="/admin/settings" replace />;
  if (data && isFetchedAfterMount && !error) return <RulesForm rules={data} />;
  return (
    <StaffPage>
      <PageHeader title="Booking rules" backTo="/admin/settings" backLabel="Back to settings" />
      {error ? (
        <ErrorState heading="Couldn't open this page" message={apiErrorMessage(error, "Check your connection and try again.")} onRetry={() => void refetch()} />
      ) : (
        <Skeleton height={420} />
      )}
    </StaffPage>
  );
}

function RulesForm({ rules }: { rules: SalonRules }) {
  const navigate = useNavigate();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const save = useSaveSalonRules();
  const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<RulesFields>({
    resolver: zodResolver(RulesSchema),
    defaultValues: {
      depositsEnabled: rules.depositsEnabled,
      autoApprove: rules.autoApprove,
      depositPercent: String(rules.depositPercent),
      holdMinutes: String(rules.holdMinutes),
      freeCancelHours: String(rules.freeCancelHours),
      noticeHours: String(rules.minimumNoticeMinutes / 60),
      maxAdvanceDays: String(rules.maxAdvanceDays),
      cleanUpMinutes: String(rules.cleanUpMinutes),
      pedicureChairs: rules.pedicureChairs === null ? "" : String(rules.pedicureChairs),
      leaveDaysPerYear: String(rules.leaveDaysPerYear),
    },
  });
  const [depositsEnabled, autoApprove] = watch(["depositsEnabled", "autoApprove"]);

  const onSubmit = ({ noticeHours, pedicureChairs, ...f }: RulesFields) =>
    save.mutate(
      {
        depositsEnabled: f.depositsEnabled,
        autoApprove: f.autoApprove,
        depositPercent: Number(f.depositPercent),
        holdMinutes: Number(f.holdMinutes),
        freeCancelHours: Number(f.freeCancelHours),
        minimumNoticeMinutes: Number(noticeHours) * 60,
        maxAdvanceDays: Number(f.maxAdvanceDays),
        cleanUpMinutes: Number(f.cleanUpMinutes),
        pedicureChairs: pedicureChairs === "" ? null : Number(pedicureChairs),
        leaveDaysPerYear: Number(f.leaveDaysPerYear),
      },
      {
        onSuccess: () => {
          showToast({ type: "success", message: "Booking rules saved. Bookings already made don't change." });
          navigate("/admin/settings");
        },
        onError: (error) => showToast({ type: "error", message: apiErrorMessage(error, "Couldn't save the rules. Try again.") }),
      },
    );
  /** A switch counts as soon as it is flipped, like everywhere else. Numbers still being typed are left alone. */
  const flip = (name: "depositsEnabled" | "autoApprove", on: boolean, saved: string) => {
    setValue(name, on);
    save.mutate(
      { [name]: on },
      {
        onSuccess: () => showToast({ type: "success", message: saved }),
        onError: (error) => {
          setValue(name, !on);
          showToast({ type: "error", message: apiErrorMessage(error, "Couldn't save. Try again.") });
        },
      },
    );
  };
  const onSave = () => void handleSubmit(onSubmit)();
  const number = (label: string, name: Exclude<keyof RulesFields, "depositsEnabled" | "autoApprove">) => (
    <Input label={label} inputMode={name === "noticeHours" ? "decimal" : "numeric"} error={errors[name]?.message} {...register(name)} />
  );
  const hint = "mt-2 text-sm text-ink-2";

  return (
    <StaffPage>
      <PageHeader
        title="Booking rules"
        backTo="/admin/settings"
        backLabel="Back to settings"
        action={<Button fullWidth={false} className="hidden md:inline-flex" loading={save.isPending} disabled={!isOnline} onClick={onSave}>Save rules</Button>}
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Deposit">
            <Switch
              label="Ask for a deposit online"
              hint="Website bookings wait for it. Walk-ins and phone bookings don't"
              checked={depositsEnabled}
              disabled={save.isPending || !isOnline}
              onChange={(on) => flip("depositsEnabled", on, on ? "New website bookings now ask for a deposit." : "New website bookings no longer ask for a deposit.")}
            />
            <div className="mt-3 grid grid-cols-2 items-start gap-3">
              {number("Deposit, %", "depositPercent")}
              {number("Minutes to pay it", "holdMinutes")}
            </div>
            <p className={hint}>Unpaid times are given back when the minutes run out.</p>
            <div className="mt-3 border-t border-line pt-3">
              <Switch
                label="Approve automatically"
                hint="A paid deposit confirms the booking"
                checked={autoApprove}
                disabled={save.isPending || !isOnline}
                onChange={(on) => flip("autoApprove", on, on ? "A paid deposit now confirms the booking." : "Bookings with a paid deposit now wait for approval.")}
              />
            </div>
          </Panel>
          <Panel title="Changing or cancelling">
            {number("Free until, hours before the visit", "freeCancelHours")}
            <p className={hint}>For bookings with a deposit. After this, clients call the salon to reschedule, and a late cancellation keeps the deposit.</p>
          </Panel>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Times clients can book">
            <div className="grid grid-cols-2 items-start gap-3">
              {number("Shortest notice, hours", "noticeHours")}
              {number("Days ahead", "maxAdvanceDays")}
              {number("Clean-up, minutes", "cleanUpMinutes")}
              {number("Pedicure chairs", "pedicureChairs")}
            </div>
            <p className={hint}>Leave pedicure chairs empty for no limit.</p>
          </Panel>
          <Panel title="Team">
            {number("Leave days a year", "leaveDaysPerYear")}
            <p className={hint}>You can set a different number for one person.</p>
          </Panel>
          <p className="rounded-(--radius-lg) bg-info-bg px-4.5 py-4 text-[0.9375rem]">
            <strong>Bookings already made don't change.</strong> They keep the rules the client accepted.
          </p>
          <Button className="md:hidden" loading={save.isPending} disabled={!isOnline} onClick={onSave}>Save rules</Button>
        </div>
      </div>
    </StaffPage>
  );
}

interface SwitchProps {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}

function Switch({ label, hint, checked, disabled, onChange }: SwitchProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-ink-2">{hint}</span>
      </span>
      <Toggle checked={checked} disabled={disabled} onChange={onChange} ariaLabel={label} />
    </div>
  );
}
