import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/lib/api";
import { validateOrThrow } from "@/lib/guards";
import { BusinessHoursSchema, type BusinessHoursEntry } from "@/lib/schemas";

const KEY = ["business-hours"] as const;

export function useBusinessHours() {
  return useQuery<BusinessHoursEntry[]>({
    queryKey: KEY,
    queryFn: async () => {
      const { data } = await api.get("/business-hours");
      return validateOrThrow(z.array(BusinessHoursSchema), data.data, "business hours");
    },
    staleTime: 5 * 60_000,
  });
}

export function useUpdateBusinessHours() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (hours: BusinessHoursEntry[]) => {
      await api.patch("/business-hours", { hours });
    },
    onSuccess: () => {
      for (const key of [KEY, ["slots"], ["calendar"]]) void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}
