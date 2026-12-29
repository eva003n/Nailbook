import { Link, NavLink } from "react-router-dom";
import { Ellipsis, Plus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { barItems } from "@/components/layout/navConfig";
import { COUNT_LABELS, useNavCounts } from "@/components/layout/useNavCounts";
import { useAuthStore } from "@/store/auth.store";

interface TabProps {
  to: string;
  label: string;
  icon: LucideIcon;
  count?: number;
  countLabel?: string;
}

function Tab({ to, label, icon: Icon, count = 0, countLabel }: TabProps) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "flex min-h-13 flex-1 flex-col items-center justify-center gap-1 rounded-(--radius-md) text-xs font-semibold",
          isActive ? "text-plum-deep" : "text-ink-2",
        )
      }
    >
      <span className="relative">
        <Icon className="h-6 w-6" aria-hidden="true" />
        {count > 0 && (
          <span className="absolute -top-1.5 -right-2.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 border-surface bg-error px-1 text-[0.6875rem] font-bold text-white">
            {count}
            <span className="sr-only"> {countLabel}</span>
          </span>
        )}
      </span>
      {label}
    </NavLink>
  );
}

/** Phone bar (below md). */
export default function BottomNav() {
  const counts = useNavCounts();
  const role = useAuthStore((s) => s.user?.role);
  if (!role) return null;
  const [first, second, ...rest] = barItems(role);
  const tab = (item: (typeof rest)[number]) => (
    <Tab key={item.to} {...item} count={item.badge && counts[item.badge]} countLabel={item.badge && COUNT_LABELS[item.badge]} />
  );

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface px-1.5 pt-1.5 pb-[max(env(safe-area-inset-bottom),6px)] md:hidden"
      aria-label="Primary"
    >
      {first && tab(first)}
      {second && tab(second)}
      <Link to="/admin/bookings/new" className="flex min-h-13 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold text-ink-2">
        <span className="flex h-6 w-9 items-center justify-center rounded-lg bg-plum-strong text-white">
          <Plus className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        Book
      </Link>
      {rest.map(tab)}
      <Tab to="/admin/more" label="More" icon={Ellipsis} count={counts.reviews} countLabel={COUNT_LABELS.reviews} />
    </nav>
  );
}
