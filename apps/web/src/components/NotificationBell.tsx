/**
 * NotificationBell — opens notifications; a red dot means something is unread.
 */
import { useEffect } from "react";
import { Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useUnreadCount } from "@/hooks/useNotifications";

export default function NotificationBell() {
  const navigate = useNavigate();
  const { data: unreadData } = useUnreadCount();
  const unread = unreadData?.count ?? 0;

  // Keep the number on the app icon right, where that is supported.
  useEffect(() => {
    if (unreadData && "setAppBadge" in navigator) navigator.setAppBadge(unreadData.count).catch(() => undefined);
  }, [unreadData]);

  return (
    <button
      onClick={() => navigate("/admin/notifications")}
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-(--radius-md) border border-border-strong bg-surface text-ink transition-colors hover:bg-petal hover:text-plum-deep"
      aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
    >
      <Bell size={20} strokeWidth={2} aria-hidden="true" />
      {unread > 0 && <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full border-2 border-surface bg-error" aria-hidden="true" />}
    </button>
  );
}
