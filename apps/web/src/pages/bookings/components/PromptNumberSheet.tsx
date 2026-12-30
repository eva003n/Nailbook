import { useState } from "react";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { useOnline } from "@/hooks/useOnline";
import { formatKes } from "@/lib/format";
import { toKenyanPhone } from "@/lib/phone";

interface PromptNumberSheetProps {
  /** Null when they gave no name */
  name: string | null;
  amountKes: number;
  isSending: boolean;
  onSend: (phone: string) => void;
  /** Keep it stable between renders: the sheet moves focus when it changes */
  onClose: () => void;
}

/** Asks which number pays, for a walk-in who gave none. It stays on the payment only. */
export function PromptNumberSheet({ name, amountKes, isSending, onSend, onClose }: PromptNumberSheetProps) {
  const [typed, setTyped] = useState("");
  const { isOnline } = useOnline();
  const phone = toKenyanPhone(typed);
  const isWrong = !phone && typed.replace(/\D/g, "").length >= 9;
  return (
    <BottomSheet open title="Which number should get the prompt?" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (phone) onSend(phone);
        }}
      >
        <p className="mb-3.5">{name ? `${name} pays` : "They pay"} {formatKes(amountKes)}.</p>
        <Input
          label="M-Pesa number"
          type="tel"
          autoComplete="off"
          value={typed}
          error={isWrong ? "Enter a Kenyan mobile number, like 0712 345 678" : undefined}
          onChange={(e) => setTyped(e.target.value)}
        />
        <p className="mt-1.5 text-sm text-ink-2">Kept with this payment only. It doesn't save {name ?? "them"} as a client.</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button type="submit" loading={isSending} disabled={!isOnline || !phone}>Send M-Pesa prompt</Button>
          <Button type="button" variant="secondary" fullWidth onClick={onClose}>Go back</Button>
        </div>
      </form>
    </BottomSheet>
  );
}
