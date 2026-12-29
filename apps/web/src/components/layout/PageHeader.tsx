/**
 * Title, a line under it, actions, and the bell on the right.
 * `backTo` adds a back button for pages that sit under another page.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import NotificationBell from "@/components/NotificationBell";

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  backTo?: string;
  backLabel?: string;
  action?: ReactNode;
}

export default function PageHeader({ title, subtitle, backTo, backLabel = "Back", action }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {backTo && (
          <Link
            to={backTo}
            aria-label={backLabel}
            className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-(--radius-md) text-plum-deep hover:bg-petal"
          >
            <ChevronLeft size={24} aria-hidden="true" />
          </Link>
        )}
        <div className="min-w-0">
          <h1 className="font-display text-[1.75rem] leading-9 font-bold tracking-[-0.02em] text-ink md:text-[2rem] md:leading-10">{title}</h1>
          {subtitle && <p className="text-[0.9375rem] leading-6 text-ink-2">{subtitle}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <span className="hidden items-center gap-3 md:flex">{action}</span>
        <NotificationBell />
      </div>
      {action && <div className="flex w-full flex-wrap items-center gap-2.5 md:hidden">{action}</div>}
    </header>
  );
}

/** Standard page width and spacing for the staff app. */
export function StaffPage({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-5 pt-5 pb-6 md:px-7 md:pt-7 lg:px-9">{children}</div>;
}
