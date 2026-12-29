import { seesAllClients } from "@/lib/roles";
import { useAuthStore } from "@/store/auth.store";
import { OwnerToday } from "./OwnerToday";
import { MyDay } from "./MyDay";

/** The first screen after logging in: the salon for the owner and front desk, their own day for a technician. */
export function DashboardPage() {
  const role = useAuthStore((s) => s.user?.role);
  return seesAllClients(role) ? <OwnerToday /> : <MyDay />;
}
