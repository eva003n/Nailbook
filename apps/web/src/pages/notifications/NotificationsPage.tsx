import { useNavigate } from "react-router-dom";
import { Bell, CalendarDays, Wallet, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { Panel } from "@/components/ui/Panel";
import { TextButton, TextLink } from "@/components/ui/TextButton";
import { seesAllClients } from "@/lib/roles";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";
import { apiErrorMessage } from "@/lib/apiError";
import { formatDayName, formatPhone, formatTime, formatWhen, isToday, phoneHref } from "@/lib/format";
import type { Notification } from "@/lib/notification-schemas";
import { useMarkAllAsRead, useMarkAsRead, useNotifications, useSendAgain, useUnsentMessages } from "@/hooks/useNotifications";

function look(type: string): { icon: LucideIcon; tone: string } {
  if (type === "PAYMENT_REVIEW") return { icon: Wallet, tone: "bg-warning-bg text-warning" };
  if (type.startsWith("PAYMENT")) return { icon: Wallet, tone: "bg-success-bg text-success" };
  if (type === "BOOKING_CREATED") return { icon: CalendarDays, tone: "bg-warning-bg text-warning" };
  if (type === "BOOKING_CANCELLED") return { icon: CalendarDays, tone: "bg-error-bg text-error" };
  return { icon: CalendarDays, tone: "bg-info-bg text-info" };
}

function Row({ notification: n, onOpen }: { notification: Notification; onOpen: () => void }) {
  const { icon: Icon, tone } = look(n.type);
  return (
    <li className="border-t border-line">
      <button type="button" onClick={onOpen} className="flex w-full items-start gap-3.5 py-3.5 text-left hover:bg-paper">
        <span className={cn("flex h-11 w-10.5 shrink-0 rounded-t-full rounded-b items-center justify-center", tone)} aria-hidden="true">
          <Icon size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block", !n.readAt && "font-semibold")}>{n.payload?.subject ?? "Update"}</span>
          <span className="block text-[0.9375rem] text-ink-2">{n.payload?.text ?? (n.booking ? `Booking ${n.booking.reference}` : "")}</span>
        </span>
        <span className="shrink-0 text-sm text-ink-2">{isToday(n.createdAt) ? formatTime(n.createdAt) : formatDayName(n.createdAt)}</span>
      </button>
    </li>
  );
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const isFrontDesk = useAuthStore((s) => seesAllClients(s.user?.role));
  const showToast = useUiStore((s) => s.showToast);
  const list = useNotifications();
  const unsent = useUnsentMessages(isFrontDesk);
  const markRead = useMarkAsRead();
  const markAll = useMarkAllAsRead();
  const sendAgain = useSendAgain();

  const unread = (list.data ?? []).filter((n) => !n.readAt);
  const read = (list.data ?? []).filter((n) => n.readAt);
  // A message about a visit that has passed no longer matters.
  const failed = (unsent.data ?? []).filter((n) => n.booking?.appointmentAt && Date.parse(n.booking.appointmentAt) > Date.now());

  const open = (n: Notification) => {
    if (!n.readAt) markRead.mutate(n.id);
    if (n.booking) navigate(`/admin/bookings/${n.booking.id}`);
  };

  return (
    <StaffPage>
      <PageHeader
        title="Notifications"
        action={
          unread.length > 0 && (
            <Button variant="secondary" loading={markAll.isPending} onClick={() => markAll.mutate()}>Mark all as read</Button>
          )
        }
      />
      {failed.length > 0 && (
        <Panel title="Messages that weren't sent" flush>
          <ul className="mt-1.5">
            {failed.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line py-3">
                <span className="min-w-0">
                  <span className="block font-semibold">{n.channel === "SMS" ? "SMS" : "Email"} to {n.booking?.customer?.name ?? "a client"}</span>
                  <span className="block text-[0.9375rem] text-ink-2">
                    Call before {n.booking?.appointmentAt ? formatWhen(n.booking.appointmentAt) : "the visit"}
                    {n.lastError ? `. ${n.lastError}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-4">
                  {n.booking?.customer && (
                    <a href={phoneHref(n.booking.customer.phone)} className="text-[0.9375rem] font-semibold text-plum-deep hover:underline">
                      Call {formatPhone(n.booking.customer.phone)}
                    </a>
                  )}
                  <TextButton
                    disabled={sendAgain.isPending}
                    onClick={() =>
                      sendAgain.mutate(n.id, {
                        onSuccess: () => showToast({ type: "success", message: "Trying again." }),
                        onError: (error) => showToast({ type: "error", message: apiErrorMessage(error, "Couldn't try again. Call the client instead.") }),
                      })
                    }
                  >
                    Try again
                  </TextButton>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {list.error ? (
        <ErrorState heading="Couldn't load notifications" message="Check your connection and try again." onRetry={() => void list.refetch()} />
      ) : list.isLoading ? (
        <Skeleton height={240} />
      ) : list.data?.length === 0 ? (
        <EmptyState icon={Bell} heading="Nothing yet" description="New bookings, changes and payments show here." action={<TextLink to="/admin/settings/device">Turn on alerts</TextLink>} />
      ) : (
        [
          { title: "New", items: unread },
          { title: "Earlier", items: read },
        ]
          .filter((group) => group.items.length > 0)
          .map((group) => (
            <Panel key={group.title} title={group.title} flush>
              <ul className="mt-1.5">{group.items.map((n) => <Row key={n.id} notification={n} onOpen={() => open(n)} />)}</ul>
            </Panel>
          ))
      )}
    </StaffPage>
  );
}
