import { useState } from "react";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import { RadioCards } from "@/components/ui/RadioCards";
import { useTellDelay } from "@/hooks/useBookings";
import { useOnline } from "@/hooks/useOnline";
import { apiErrorMessage } from "@/lib/apiError";
import { firstName, formatDateShort, formatPhone, formatTime } from "@/lib/format";
import { useUiStore } from "@/store/ui.store";

const MINUTES = ["10", "15", "20", "30"] as const;

interface RunningLateSheetProps {
  booking: { id: string; appointmentAt: string; customer: { name: string; phone: string | null } };
  onClose: () => void;
}

/** Texts a client that their visit starts late. Nothing in the calendar changes. */
export function RunningLateSheet({ booking, onClose }: RunningLateSheetProps) {
  const [minutes, setMinutes] = useState<(typeof MINUTES)[number]>("15");
  const tell = useTellDelay();
  const { isOnline } = useOnline();
  const showToast = useUiStore((s) => s.showToast);
  const name = firstName(booking.customer.name);
  const time = formatTime(booking.appointmentAt);

  const onSend = () =>
    tell.mutate(
      { id: booking.id, minutes: Number(minutes) },
      {
        onSuccess: () => {
          showToast({ type: "success", message: `${name} gets an SMS about the delay.` });
          onClose();
        },
        onError: (error) => showToast({ type: "error", message: apiErrorMessage(error, "Couldn't send it. Call the client instead.") }),
      },
    );

  return (
    <BottomSheet open title={`Tell ${name} you're running late?`} onClose={onClose}>
      <p className="mb-4 text-ink-2">Visit at {time}. The booking time doesn't change.</p>
      <RadioCards
        label="About how late?"
        className="grid-cols-2"
        options={MINUTES.map((m) => ({ value: m, label: `${m} min` }))}
        value={minutes}
        onChange={setMinutes}
      />
      <div className="my-4 rounded-(--radius-md) bg-surface-raised px-4 py-3">
        <p className="text-sm text-ink-2">SMS to {booking.customer.phone ? formatPhone(booking.customer.phone) : name}</p>
        <p className="mt-1">Hi {name}, sorry, we're running about {minutes} minutes late for your {formatDateShort(booking.appointmentAt)}, {time} visit.</p>
      </div>
      <div className="flex flex-col gap-2.5">
        <Button loading={tell.isPending} disabled={!isOnline} onClick={onSend}>Send SMS</Button>
        <Button variant="secondary" fullWidth onClick={onClose}>Not now</Button>
      </div>
    </BottomSheet>
  );
}
