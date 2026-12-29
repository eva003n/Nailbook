import { useDashboardStats } from "@/hooks/useDashboard";

export function useNavCounts() {
  const { data } = useDashboardStats();
  return { approvals: data?.pendingCount ?? 0, reviews: data?.reviewCount ?? 0 };
}

export const COUNT_LABELS = { approvals: "waiting for approval", reviews: "to review" } as const;
