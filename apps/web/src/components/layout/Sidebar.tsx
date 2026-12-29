import { NavLink } from "react-router-dom";
import { cn } from "@/lib/cn";
import { ROLE_NAMES } from "@/lib/roles";
import { sideItems } from "@/components/layout/navConfig";
import { COUNT_LABELS, useNavCounts } from "@/components/layout/useNavCounts";
import Logo from "@/components/layout/Logo";
import Avatar from "@/components/ui/Avatar";
import { useAuthStore } from "@/store/auth.store";

/** Staff menu from tablet width: icons only at md, with words at lg. */
export default function Sidebar() {
  const counts = useNavCounts();
  const user = useAuthStore((s) => s.user);
  if (!user) return null;

  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto bg-ground px-3 pt-6 pb-5 md:flex md:w-20 lg:w-58 lg:px-3.5">
      <div className="flex justify-center lg:justify-start lg:px-2.5">
        <span className="lg:hidden"><Logo onDark showWord={false} /></span>
        <span className="hidden lg:inline"><Logo onDark /></span>
      </div>

      <nav className="mt-7 flex flex-col gap-1" aria-label="Primary">
        {sideItems(user.role).map(({ to, label, icon: Icon, badge }) => {
          const count = badge ? counts[badge] : 0;
          return (
            <NavLink
              key={to}
              to={to}
              title={label}
              className={({ isActive }) =>
                cn(
                  "relative flex min-h-11.5 items-center justify-center gap-3 rounded-(--radius-md) px-3.5 text-[0.9375rem] font-semibold text-on-ground transition-colors focus-visible:outline-white lg:justify-start",
                  isActive ? "bg-ground-2" : "hover:bg-ground-2/50",
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="sr-only lg:not-sr-only">{label}</span>
              {badge && count > 0 && (
                <span className="absolute top-1 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-nail px-1.5 text-xs font-bold text-[#2b1d27] lg:static lg:ml-auto">
                  {count}
                  <span className="sr-only"> {COUNT_LABELS[badge]}</span>
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-auto flex items-center justify-center gap-3 pt-6 lg:justify-start lg:px-2">
        <Avatar name={user.name} />
        <div className="hidden min-w-0 lg:block">
          <div className="truncate text-[0.9375rem] font-semibold text-on-ground">{user.name}</div>
          <div className="text-sm text-on-ground-2">{ROLE_NAMES[user.role]}</div>
        </div>
      </div>
    </aside>
  );
}
