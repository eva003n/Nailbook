import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Plus, UserPlus } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { FilterChips } from "@/components/ui/FilterChips";
import { useCalendarDay } from "@/hooks/useTechnicians";
import { useNow } from "@/hooks/useNow";
import { bookedEntries, dayRange } from "@/lib/day";
import { cn } from "@/lib/cn";
import { formatDateShort, formatTime, plural } from "@/lib/format";
import { addDays, minutesOfDay, nairobiDay, nairobiTime } from "@/lib/time";
import { TechnicianColumn } from "./TechnicianColumn";
import { HOUR_HEIGHT } from "./layout";

function hourLabel(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12} ${hour < 12 || hour === 24 ? "AM" : "PM"}`;
}

/** One day, a column per technician. A phone shows one technician at a time. */
export function CalendarPage() {
  const navigate = useNavigate();
  const now = useNow();
  const today = nairobiDay(now);
  const [params, setParams] = useSearchParams();
  const asked = params.get("date");
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today;
  const [chosen, setChosen] = useState<string | null>(null);
  const { data: day, isLoading, error, refetch } = useCalendarDay(date);

  const go = (to: string) => setParams(to === today ? {} : { date: to }, { replace: true });
  const technicians = day?.technicians ?? [];
  const onPhone = technicians.find((t) => t.id === chosen) ?? technicians[0];
  const range = day ? dayRange(day) : { from: 0, to: 0 };
  const hours = Array.from({ length: (range.to - range.from) / 60 }, (_, i) => range.from + i * 60);
  const nowMinutes = minutesOfDay(now);
  const showNow = date === today && nowMinutes >= range.from && nowMinutes < range.to;
  const nowTop = ((nowMinutes - range.from) / 60) * HOUR_HEIGHT;

  return (
    <StaffPage>
      <PageHeader
        title={formatDateShort(nairobiTime(date, "12:00"))}
        subtitle={day && !day.salon.isOpen ? "The salon is closed" : "Shaded strips after bookings are clean-up time"}
        action={
          <>
            <Button variant="secondary" className="px-3" aria-label="Previous day" onClick={() => go(addDays(date, -1))}>
              <ChevronLeft size={20} aria-hidden="true" />
            </Button>
            <Button variant="secondary" onClick={() => go(today)}>Today</Button>
            <Button variant="secondary" className="px-3" aria-label="Next day" onClick={() => go(addDays(date, 1))}>
              <ChevronRight size={20} aria-hidden="true" />
            </Button>
            <Button fullWidth={false} className="hidden md:inline-flex" onClick={() => navigate(`/admin/bookings/new?date=${date}`)}>
              <Plus size={18} aria-hidden="true" />
              New booking
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState heading="Couldn't load the calendar" message="Check your connection and try again." onRetry={() => void refetch()} />
      ) : isLoading || !day ? (
        <Skeleton height={620} />
      ) : technicians.length === 0 || !onPhone ? (
        <EmptyState icon={UserPlus} heading="No technicians yet" description="Add the people who do nails in Settings, under Team. Clients can book once someone is there." />
      ) : (
        <>
          {technicians.length > 1 && (
            <FilterChips
              label="Technician"
              className="md:hidden"
              options={technicians.map((t) => ({ value: t.id, label: t.name }))}
              value={onPhone.id}
              onChange={setChosen}
            />
          )}
          <div className="overflow-x-auto rounded-(--radius-panel) border border-line bg-surface p-3 md:p-5">
            <div className="flex min-w-max md:min-w-full">
              <div className="w-14 shrink-0 md:w-16">
                <div className="h-15" />
                <div className="relative" style={{ height: hours.length * HOUR_HEIGHT }}>
                  {hours.map((h, i) => (
                    <span key={h} className="absolute left-0 text-sm text-ink-2" style={{ top: i * HOUR_HEIGHT }}>{hourLabel(h)}</span>
                  ))}
                  {showNow && (
                    <span
                      className="absolute -left-1 z-20 -translate-y-1/2 rounded-md bg-error px-1.5 py-0.5 text-xs font-bold text-white tabular-nums"
                      style={{ top: nowTop }}
                    >
                      <span className="sr-only">Now, </span>
                      {formatTime(now.toISOString()).replace(/ .M$/, "")}
                    </span>
                  )}
                </div>
              </div>
              {technicians.map((technician) => (
                <section
                  key={technician.id}
                  aria-label={technician.name}
                  className={cn("w-[calc(100vw-122px)] flex-1 md:block md:w-auto md:min-w-44", technician.id !== onPhone.id && "hidden")}
                >
                  <div className="flex h-15 items-start gap-2.5 px-2">
                    <Avatar name={technician.name} size="sm" />
                    <div className="min-w-0 leading-5">
                      <h2 className="truncate font-semibold text-ink">{technician.name}</h2>
                      <p className="truncate text-sm text-ink-2">{plural(bookedEntries(technician).length, "booking")}</p>
                    </div>
                  </div>
                  <TechnicianColumn technician={technician} date={date} from={range.from} to={range.to} nowTop={showNow ? nowTop : null} />
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </StaffPage>
  );
}
