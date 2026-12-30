import { useState } from "react";
import Button from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { TextArea } from "@/components/ui/TextArea";
import { TextButton, TextLink } from "@/components/ui/TextButton";
import { useUpdateNotes } from "@/hooks/useBookings";
import { useUiStore } from "@/store/ui.store";
import { apiErrorMessage } from "@/lib/apiError";
import type { Booking } from "@/lib/schemas";

/** The client's note and anything staff add. */
export function NotesPanel({ booking }: { booking: Booking }) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = useUpdateNotes();
  const showToast = useUiStore((s) => s.showToast);

  const onSave = () =>
    save.mutate(
      { id: booking.id, notes: draft?.trim() || null },
      {
        onSuccess: () => setDraft(null),
        onError: (error) => showToast({ type: "error", message: apiErrorMessage(error, "Couldn't save the note. Try again.") }),
      },
    );

  return (
    <Panel
      title="Good to know"
      action={draft === null && <TextButton onClick={() => setDraft(booking.notes ?? "")}>{booking.notes ? "Edit" : "Add a note"}</TextButton>}
    >
      {draft === null ? (
        <p className={booking.notes ? "whitespace-pre-line" : "text-ink-2"}>{booking.notes ?? "No notes for this visit."}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <TextArea label="Note for this visit" rows={3} maxLength={500} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="grid grid-cols-2 gap-2.5">
            <Button loading={save.isPending} onClick={onSave}>Save</Button>
            <Button variant="secondary" fullWidth onClick={() => setDraft(null)}>Cancel</Button>
          </div>
        </div>
      )}
      {booking.customer.id && <TextLink to={`/admin/customers/${booking.customer.id}`} className="mt-2">Open client</TextLink>}
    </Panel>
  );
}
