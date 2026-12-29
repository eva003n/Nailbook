import { Link, Navigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Badge from "@/components/ui/Badge";
import { moreItems } from "@/components/layout/navConfig";
import { useNavCounts } from "@/components/layout/useNavCounts";
import { useAuthStore } from "@/store/auth.store";

/** Phone only: what the bottom bar has no room for. */
export function MorePage() {
  const user = useAuthStore((s) => s.user);
  const counts = useNavCounts();
  if (!user) return <Navigate to="/admin/login" replace />;

  return (
    <StaffPage>
      <PageHeader title="More" />
      <ul className="rounded-(--radius-panel) border border-line bg-surface px-4.5">
        {moreItems(user.role).map(({ to, label, icon: Icon, badge }) => {
          const count = badge ? counts[badge] : 0;
          return (
            <li key={to} className="border-b border-line last:border-b-0">
              <Link to={to} className="flex min-h-15 items-center gap-4 font-semibold hover:text-plum-deep">
                <Icon size={22} className="text-plum-deep" aria-hidden="true" />
                {label}
                <span className="ml-auto flex items-center gap-3">
                  {count > 0 && <Badge variant="warning">{count} to review</Badge>}
                  <ChevronRight size={20} className="text-ink-2" aria-hidden="true" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </StaffPage>
  );
}
