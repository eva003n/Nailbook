import { useState } from "react";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { Panel } from "@/components/ui/Panel";
import { TextButton } from "@/components/ui/TextButton";
import { useTeam } from "@/hooks/useTeam";
import { useTechnicians } from "@/hooks/useTechnicians";
import { ROLE_NAMES } from "@/lib/roles";
import { useAuthStore } from "@/store/auth.store";
import { AddLogin, ManageLogin } from "../components/LoginSheets";

/** Who can log in. Separate from Team, because a technician may not need a login and a receptionist takes no bookings. */
export function Logins() {
  const me = useAuthStore((s) => s.user?.id);
  const { data, isLoading, error, refetch } = useTeam();
  const technicians = useTechnicians(true);
  const [open, setOpen] = useState<string | null>(null);
  const member = data?.find((m) => m.id === open);

  return (
    <Panel title="Logins" action={<TextButton disabled={!technicians.data} onClick={() => setOpen("new")}>Add login</TextButton>} flush>
      {error ? (
        <ErrorState heading="Couldn't load the logins" message="Check your connection and try again." onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton height={160} className="mt-3" />
      ) : (
        <ul className="mt-1.5">
          {data?.map((m) => (
            <li key={m.id} className="flex items-center gap-3.5 border-t border-line py-3">
              <Avatar name={m.name} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{m.name}</span>
                <span className="block text-[0.9375rem] text-ink-2 [overflow-wrap:anywhere]">{ROLE_NAMES[m.role]}, {m.email}</span>
                {!m.isActive ? (
                  <Badge className="mt-1">Turned off</Badge>
                ) : (
                  !m.hasPassword && <Badge variant="warning" className="mt-1">Hasn't chosen a password yet</Badge>
                )}
              </span>
              {m.id === me ? (
                <Badge>You</Badge>
              ) : (
                m.role !== "OWNER" && <TextButton aria-label={`Manage ${m.name}'s login`} onClick={() => setOpen(m.id)}>Manage</TextButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {open === "new" && <AddLogin technicians={(technicians.data ?? []).filter((t) => !t.userId)} onClose={() => setOpen(null)} />}
      {member && <ManageLogin member={member} onClose={() => setOpen(null)} />}
    </Panel>
  );
}
