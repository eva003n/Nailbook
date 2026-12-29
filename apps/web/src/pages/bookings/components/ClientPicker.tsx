import { useState } from "react";
import Avatar from "@/components/ui/Avatar";
import Input from "@/components/ui/Input";
import { Panel } from "@/components/ui/Panel";
import { SearchField } from "@/components/ui/SearchField";
import { TextButton } from "@/components/ui/TextButton";
import { useDebounced } from "@/hooks/useDebounced";
import { formatPhone } from "@/lib/format";
import { toKenyanPhone } from "@/lib/phone";
import { apiErrorMessage } from "@/lib/apiError";
import { useClientLookup, useCustomers } from "@/hooks/useCustomers";
import { seesAllClients } from "@/lib/roles";
import { useAuthStore } from "@/store/auth.store";

export interface ClientChoice {
  /** The phone is missing when a technician found them by number */
  existing: { id: string; name: string; phone?: string | null } | null;
  name: string;
  phone: string;
  email: string;
}

// eslint-disable-next-line react-refresh/only-export-components
export const EMPTY_CLIENT: ClientChoice = { existing: null, name: "", phone: "", email: "" };

/** Technicians can't browse clients, so they find one by the number the client gives them. */
function PhoneLookup({ onFound, onNew }: { onFound: (client: { id: string; name: string }) => void; onNew: (phone: string) => void }) {
  const [phone, setPhone] = useState("");
  const complete = toKenyanPhone(phone);
  const { data: found, isFetching, error } = useClientLookup(complete);

  return (
    <Panel title="Client" action={<TextButton onClick={() => onNew(phone)}>New client</TextButton>}>
      <Input label="Client's phone number" type="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <div aria-live="polite">
        {!complete ? (
          <p className="mt-2 text-sm text-ink-2">Type the full number to find someone who has booked before.</p>
        ) : isFetching ? (
          <p className="mt-2 text-sm text-ink-2">Looking…</p>
        ) : error ? (
          <p className="mt-2 text-sm text-error">{apiErrorMessage(error, "Couldn't look up this number. Check your connection and try again.")}</p>
        ) : found ? (
          <button type="button" onClick={() => onFound(found)} className="mt-2 flex w-full items-center gap-3 py-2.5 text-left hover:bg-paper">
            <Avatar name={found.name} />
            <span className="font-semibold">Book for {found.name}</span>
          </button>
        ) : (
          <p className="mt-3 text-[0.9375rem] text-ink-2">
            Nobody has this number. <TextButton onClick={() => onNew(phone)}>Add a new client</TextButton>
          </p>
        )}
      </div>
    </Panel>
  );
}

/** Find a client, or type in a new one. */
export function ClientPicker({ value, onChange }: { value: ClientChoice; onChange: (value: ClientChoice) => void }) {
  const isFrontDesk = useAuthStore((s) => seesAllClients(s.user?.role));
  const [query, setQuery] = useState("");
  const [isNew, setIsNew] = useState(false);
  const search = useDebounced(query.trim());
  const { data, isFetching } = useCustomers(search, 1, 5, isFrontDesk && search.length >= 2);
  const found = search.length >= 2 ? (data?.data ?? []) : [];

  if (value.existing) {
    return (
      <Panel title="Client" action={<TextButton onClick={() => onChange(EMPTY_CLIENT)}>Change</TextButton>}>
        <div className="flex items-center gap-3">
          <Avatar name={value.existing.name} />
          <div>
            <p className="font-semibold">{value.existing.name}</p>
            {value.existing.phone && <p className="text-[0.9375rem] text-ink-2">{formatPhone(value.existing.phone)}</p>}
          </div>
        </div>
      </Panel>
    );
  }

  if (isNew) {
    const badPhone = value.phone.replace(/\D/g, "").length >= 9 && !toKenyanPhone(value.phone);
    return (
      <Panel title="New client" action={<TextButton onClick={() => setIsNew(false)}>Find a client instead</TextButton>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name" autoComplete="off" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />
          <Input
            label="Phone"
            type="tel"
            autoComplete="off"
            value={value.phone}
            error={badPhone ? "Enter a Kenyan mobile number, like 0712 345 678" : undefined}
            onChange={(e) => onChange({ ...value, phone: e.target.value })}
          />
          <Input label="Email (optional)" type="email" autoComplete="off" value={value.email} onChange={(e) => onChange({ ...value, email: e.target.value })} />
        </div>
        <p className="mt-3 text-sm text-ink-2">Ask the client if they agree to SMS about their bookings before you save their number.</p>
      </Panel>
    );
  }

  if (!isFrontDesk) {
    return (
      <PhoneLookup
        onFound={(client) => onChange({ ...EMPTY_CLIENT, existing: client })}
        onNew={(phone) => {
          onChange({ ...EMPTY_CLIENT, phone });
          setIsNew(true);
        }}
      />
    );
  }

  return (
    <Panel title="Client" action={<TextButton onClick={() => setIsNew(true)}>New client</TextButton>}>
      <SearchField label="Search by name or phone" value={query} onChange={setQuery} />
      {found.length > 0 && (
        <ul className="mt-2">
          {found.map((c) => (
            <li key={c.id} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => onChange({ ...EMPTY_CLIENT, existing: c })} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-paper">
                <Avatar name={c.name} />
                <span>
                  <span className="block font-semibold">{c.name}</span>
                  <span className="block text-[0.9375rem] text-ink-2">{formatPhone(c.phone)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {search.length >= 2 && !isFetching && found.length === 0 && (
        <p className="mt-3 text-[0.9375rem] text-ink-2">
          Nobody matches. <TextButton onClick={() => setIsNew(true)}>Add a new client</TextButton>
        </p>
      )}
    </Panel>
  );
}
