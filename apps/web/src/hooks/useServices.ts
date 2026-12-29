import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { validateOrThrow } from "@/lib/guards";
import { ServiceSchema, AvailableSlotsResponseSchema } from "@/lib/schemas";
import { z } from "zod";
import type { Service } from "@/lib/schemas";

export const serviceKeys = {
  all: ["services"] as const,
  list: (includeInactive: boolean) => ["services", "list", includeInactive] as const,
  detail: (id: string) => ["services", "detail", id] as const,
};

/** `fresh` asks again on every visit. Forms need it, so they never start from old data. */
export function useServices(includeInactive = false, fresh = false) {
  return useQuery<Service[]>({
    queryKey: serviceKeys.list(includeInactive),
    queryFn: async () => {
      const { data } = await api.get("/services", { params: includeInactive ? { includeInactive: true } : {} });
      const validated = validateOrThrow(
        z.array(ServiceSchema),
        data.data,
        "GET /services",
      );
      return validated;
    },
    staleTime: 5 * 60_000,
    refetchOnMount: fresh ? "always" : true,
  });
}

export function useCreateService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      name: string;
      description?: string;
      category: Service["category"];
      durationMinutes: number;
      priceKes: number;
    }) => {
      const { data } = await api.post("/services", input);
      return validateOrThrow(ServiceSchema, data.data, "POST /services");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceKeys.all });
      // Who does what can change with the price list
      queryClient.invalidateQueries({ queryKey: ["technicians"] });
    },
  });
}

export function useUpdateService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<Service> & { id: string }) => {
      const { data } = await api.patch(`/services/${id}`, updates);
      return validateOrThrow(ServiceSchema, data.data, "PATCH /services/:id");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceKeys.all });
      // Who does what can change with the price list
      queryClient.invalidateQueries({ queryKey: ["technicians"] });
    },
  });
}

export function useDeleteService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/services/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceKeys.all });
      // Who does what can change with the price list
      queryClient.invalidateQueries({ queryKey: ["technicians"] });
    },
  });
}

export interface SlotQuery {
  serviceIds: string[];
  date: string;
  /** Leave out for anyone who is free */
  technicianId?: string;
  /** The booking being rescheduled doesn't block itself */
  excludeBookingId?: string;
}

export function useAvailableSlots({ serviceIds, ...query }: SlotQuery) {
  return useQuery({
    queryKey: ["slots", serviceIds, query],
    queryFn: async () => {
      const { data } = await api.get("/slots/availability", { params: { serviceIds: serviceIds.join(","), ...query } });
      return validateOrThrow(AvailableSlotsResponseSchema, data.data, "GET /slots/availability").slots;
    },
    enabled: serviceIds.length > 0 && Boolean(query.date),
    staleTime: 15_000,
  });
}
