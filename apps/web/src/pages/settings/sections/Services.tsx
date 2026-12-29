import { useState } from "react";
import { Link } from "react-router-dom";
import Badge from "@/components/ui/Badge";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { Panel } from "@/components/ui/Panel";
import { TextButton, TextLink } from "@/components/ui/TextButton";
import { useSalonRules } from "@/hooks/useSalonRules";
import { useServices } from "@/hooks/useServices";
import { formatDuration, formatKes } from "@/lib/format";

const SHOWN = 4;

export function Services() {
  const { data = [], isLoading, error, refetch } = useServices(true);
  const { data: rules } = useSalonRules();
  const [all, setAll] = useState(false);
  return (
    <Panel title="Services" action={<TextLink to="/admin/settings/services/new" label="Add a service">Add</TextLink>} flush>
      {error ? (
        <ErrorState heading="Couldn't load services" message="Check your connection and try again." onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton height={200} className="mt-3" />
      ) : data.length === 0 ? (
        <p className="mt-3 text-[0.9375rem] text-ink-2">Add what clients can book.</p>
      ) : (
        <ul className="mt-1.5">
          {data.slice(0, all ? undefined : SHOWN).map((s) => (
            <li key={s.id} className="border-t border-line">
              <Link to={`/admin/settings/services/${s.id}`} className="flex items-center justify-between gap-4 py-3 hover:bg-paper">
                <span>
                  <span className="flex items-center gap-2 font-semibold">
                    {s.name}
                    {!s.isActive && <Badge>Hidden</Badge>}
                  </span>
                  <span className="block text-[0.9375rem] text-ink-2">{formatDuration(s.durationMinutes)}{rules && rules.cleanUpMinutes > 0 ? `, then ${rules.cleanUpMinutes} min clean-up` : ""}</span>
                </span>
                <span className="whitespace-nowrap tabular-nums">{formatKes(s.priceKes)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data.length > SHOWN && !all && <TextButton className="mt-1" onClick={() => setAll(true)}>See all {data.length} services</TextButton>}
    </Panel>
  );
}
