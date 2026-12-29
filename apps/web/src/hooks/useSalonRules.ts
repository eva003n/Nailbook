import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { validateOrThrow } from "@/lib/guards";
import { SalonRulesSchema, type SalonRules } from "@/lib/schemas";

const KEY = ["salon-rules"] as const;

/** Owner only. `fresh` asks again on every visit, so a form never starts from old data. */
export function useSalonRules(fresh = false) {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data } = await api.get("/settings");
      return validateOrThrow(SalonRulesSchema, data.data, "GET /settings");
    },
    staleTime: 5 * 60_000,
    refetchOnMount: fresh ? "always" : true,
  });
}

export function useSaveSalonRules() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: Partial<SalonRules>) => {
      const { data } = await api.patch("/settings", changes);
      return validateOrThrow(SalonRulesSchema, data.data, "PATCH /settings");
    },
    onSuccess: (rules) => {
      queryClient.setQueryData(KEY, rules);
      for (const key of [["slots"], ["public"], ["technicians", "leave"]]) void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}
