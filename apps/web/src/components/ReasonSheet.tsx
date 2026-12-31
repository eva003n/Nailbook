import { useState } from "react";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import { RadioCards } from "@/components/ui/RadioCards";

interface ReasonSheetProps<T extends string> {
  title: string;
  description?: string;
  question: string;
  options: { value: T; label: string }[];
  initial: T;
  confirmLabel: string;
  cancelLabel: string;
  isConfirming?: boolean;
  disabled?: boolean;
  onConfirm: (reason: T) => void;
  /** Keep it stable between renders: the sheet moves focus when it changes */
  onClose: () => void;
}

/** One tap to say why. */
export function ReasonSheet<T extends string>(props: ReasonSheetProps<T>) {
  const [reason, setReason] = useState(props.initial);
  return (
    <BottomSheet open title={props.title} onClose={props.onClose}>
      {props.description && <p className="mb-4">{props.description}</p>}
      <RadioCards label={props.question} options={props.options} value={reason} onChange={setReason} />
      <div className="mt-5 flex flex-col gap-2">
        <Button loading={props.isConfirming} disabled={props.disabled} onClick={() => props.onConfirm(reason)}>{props.confirmLabel}</Button>
        <Button variant="secondary" fullWidth onClick={props.onClose}>{props.cancelLabel}</Button>
      </div>
    </BottomSheet>
  );
}
