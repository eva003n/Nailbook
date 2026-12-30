import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { validateOrThrow } from "@/lib/guards";
import { IfFreedSchema, WalkInListSchema, WalkInOptionsSchema } from "@/lib/schemas";
import { refreshBookings } from "@/hooks/useBookings";

export type LeftReason = "TOO_LONG" | "NO_ANSWER" | "OTHER";
export type WhyOther = "ASKED_FOR" | "COULD_NOT" | "OTHER";

export interface NewWalkIn {
  serviceIds: string[];
  name?: string;
  /** 254… */
  phone?: string;
  /** They agreed to be saved as a client */
  save: boolean;
  /** Left out for the app's suggestion */
  technicianId?: string;
  why?: WhyOther;
}

/** Waits get longer as time passes, even when nothing happens. */
const EVERY_MINUTE = 60_000;

/** Who is waiting, and today's count. */
export function useWalkIns() {
  return useQuery({
    queryKey: ["walk-ins", "today"],
    queryFn: async () => {
      const { data } = await api.get("/walk-ins");
      return validateOrThrow(WalkInListSchema, data.data, "GET /walk-ins");
    },
    staleTime: 15_000,
    refetchInterval: EVERY_MINUTE,
  });
}

/** Who could do these services, and when. */
export function useWalkInOptions(serviceIds: string[]) {
  return useQuery({
    queryKey: ["walk-ins", "options", serviceIds],
    queryFn: async () => {
      const { data } = await api.post("/walk-ins/options", { serviceIds });
      return validateOrThrow(WalkInOptionsSchema, data.data, "POST /walk-ins/options");
    },
    enabled: serviceIds.length > 0,
    staleTime: 15_000,
    refetchInterval: EVERY_MINUTE,
  });
}

/** What a no-show would free. */
export function useIfFreed(bookingId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["walk-ins", "if-freed", bookingId],
    queryFn: async () => {
      const { data } = await api.get(`/walk-ins/if-freed/${bookingId}`);
      return validateOrThrow(IfFreedSchema, data.data, "GET /walk-ins/if-freed/:bookingId");
    },
    enabled,
    staleTime: 0,
  });
}

/** Refreshes on failure too: someone else may have acted first. */
function useWalkInChange<Input>(send: (input: Input) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Input) => {
      await send(input);
    },
    onSettled: () => refreshBookings(queryClient),
  });
}

export const useAddWalkIn = () => useWalkInChange((input: NewWalkIn) => api.post("/walk-ins", input));

export const useStartNewWalkIn = () => useWalkInChange((input: NewWalkIn) => api.post("/walk-ins/start", input));

export const useDidNotStay = () =>
  useWalkInChange((input: { serviceIds: string[]; reason: LeftReason }) => api.post("/walk-ins/did-not-stay", input));

export const useStartWaiting = () => useWalkInChange((id: string) => api.post(`/walk-ins/${id}/start`, {}));

export const useMarkLeft = () =>
  useWalkInChange(({ id, reason }: { id: string; reason: LeftReason }) => api.post(`/walk-ins/${id}/left`, { reason }));

export const useSendTurnSms = () => useWalkInChange((id: string) => api.post(`/walk-ins/${id}/sms`, {}));
