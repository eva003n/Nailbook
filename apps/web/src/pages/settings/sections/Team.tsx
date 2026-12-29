import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { Panel } from "@/components/ui/Panel";
import { TextLink } from "@/components/ui/TextButton";
import { useTechnicians } from "@/hooks/useTechnicians";
import { hoursSummary } from "@/lib/hours";
import { plural } from "@/lib/format";
import type { Technician } from "@/lib/schemas";

function summary(t: Technician): string {
  const hours = hoursSummary(t.workingHours.map((h) => ({ dayOfWeek: h.dayOfWeek, start: h.startTime, end: h.endTime, open: h.isWorking })), "Off");
  const working = hours.find((h) => h.hours !== "Off");
  return `${plural(t.serviceIds.length, "service")}. ${working ? `${working.days}, ${working.hours}` : "No working hours yet"}`;
}

export function Team() {
  const { data, isLoading, error, refetch } = useTechnicians(true);
  return (
    <Panel title="Team" action={<TextLink to="/admin/settings/technicians/new">Add person</TextLink>} flush>
      {error ? (
        <ErrorState heading="Couldn't load the team" message="Check your connection and try again." onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton height={160} className="mt-3" />
      ) : data?.length === 0 ? (
        <p className="mt-3 text-[0.9375rem] text-ink-2">Add the people who do nails. Clients can't book until there is at least one.</p>
      ) : (
        <ul className="mt-1.5">
          {data?.map((t) => (
            <li key={t.id} className="flex items-center gap-3.5 border-t border-line py-3">
              <Avatar name={t.name} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-semibold">
                  {t.name}
                  {!t.isActive && <Badge>Not taking bookings</Badge>}
                </span>
                <span className="block text-[0.9375rem] text-ink-2">{summary(t)}</span>
              </span>
              <TextLink to={`/admin/settings/technicians/${t.id}`} label={`Edit ${t.name}`}>Edit</TextLink>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
