import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/lib/api";
import { validateOrThrow } from "@/lib/guards";
import { refreshBookings } from "@/hooks/useBookings";
import {
  CalendarDaySchema, CoverSchema, LeaveSchema, TechnicianSchema, TimeOffRequestSchema, type TimeOffType, type WorkingHours,
} from "@/lib/schemas";

export const technicianKeys = {
  all: ["technicians"] as const,
  list: (includeInactive: boolean) => ["technicians", "list", includeInactive] as const,
  detail: (id: string) => ["technicians", "detail", id] as const,
};

/** `fresh` asks again on every visit. Forms need it, so they never start from old data. */
export function useTechnicians(includeInactive = false, fresh = false) {
  return useQuery({
    queryKey: technicianKeys.list(includeInactive),
    queryFn: async () => {
      const { data } = await api.get("/technicians", { params: { includeInactive } });
      return validateOrThrow(z.array(TechnicianSchema), data.data, "GET /technicians");
    },
    staleTime: 5 * 60_000,
    refetchOnMount: fresh ? "always" : true,
  });
}

export function useTechnician(id: string | undefined) {
  return useQuery({
    queryKey: technicianKeys.detail(id ?? ""),
    queryFn: async () => {
      const { data } = await api.get(`/technicians/${id}`);
      return validateOrThrow(TechnicianSchema, data.data, "GET /technicians/:id");
    },
    enabled: Boolean(id),
    staleTime: 60_000,
    refetchOnMount: "always",
  });
}

/** One Nairobi day for every technician. */
export function useCalendarDay(date: string) {
  return useQuery({
    queryKey: ["calendar", date],
    queryFn: async () => {
      const { data } = await api.get("/calendar", { params: { date } });
      return validateOrThrow(CalendarDaySchema, data.data, "GET /calendar");
    },
    staleTime: 30_000,
  });
}

function useRefreshTeam() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of ["technicians", "calendar", "slots"]) void queryClient.invalidateQueries({ queryKey: [key] });
  };
}

export interface TechnicianInput {
  name: string;
  userId: string | null;
  isActive: boolean;
  serviceIds: string[];
  workingHours: WorkingHours[];
  /** Empty means the salon's number */
  leaveDays: number | null;
}

export function useSaveTechnician() {
  const refresh = useRefreshTeam();
  return useMutation({
    mutationFn: async ({ id, confirm, ...input }: Partial<TechnicianInput> & { id?: string; confirm?: boolean }) => {
      const { data } = id ? await api.patch(`/technicians/${id}`, { ...input, confirm }) : await api.post("/technicians", input);
      return validateOrThrow(TechnicianSchema, data.data, "save technician");
    },
    onSuccess: refresh,
  });
}

export function useAddTimeOff(technicianId: string) {
  const refresh = useRefreshTeam();
  return useMutation({
    mutationFn: async (input: { startsAt: string; endsAt: string; note?: string; type?: TimeOffType }) => {
      await api.post(`/technicians/${technicianId}/time-off`, input);
    },
    onSuccess: refresh,
  });
}

export function useRemoveTimeOff(technicianId: string) {
  const refresh = useRefreshTeam();
  return useMutation({
    mutationFn: async (entryId: string) => {
      await api.delete(`/technicians/${technicianId}/time-off/${entryId}`);
    },
    onSuccess: refresh,
  });
}

// ─── One date that differs from the normal week ─────────────────────────────

export interface DayInput {
  date: string;
  isWorking: boolean;
  startTime?: string;
  endTime?: string;
  breakStart?: string | null;
  breakEnd?: string | null;
  /** Save although bookings don't fit */
  confirm?: boolean;
}

export function useSetDay(technicianId: string) {
  const refresh = useRefreshTeam();
  return useMutation({
    mutationFn: async ({ date, ...day }: DayInput) => {
      await api.put(`/technicians/${technicianId}/days/${date}`, day);
    },
    onSuccess: refresh,
  });
}

/** Back to the normal week. */
export function useClearDay(technicianId: string) {
  const refresh = useRefreshTeam();
  return useMutation({
    mutationFn: async ({ date, confirm }: { date: string; confirm?: boolean }) => {
      await api.delete(`/technicians/${technicianId}/days/${date}`, { params: { confirm } });
    },
    onSuccess: refresh,
  });
}

export function useMarkSick(technicianId: string) {
  const refresh = useRefreshTeam();
  return useMutation({
    mutationFn: async (date: string) => {
      await api.post(`/technicians/${technicianId}/days/${date}/sick`, {});
    },
    onSuccess: refresh,
  });
}

export function useCover(technicianId: string, date: string) {
  return useQuery({
    queryKey: ["technicians", "cover", technicianId, date],
    queryFn: async () => {
      const { data } = await api.get(`/technicians/${technicianId}/cover`, { params: { date } });
      return validateOrThrow(CoverSchema, data.data, "GET /technicians/:id/cover");
    },
    refetchOnMount: "always",
  });
}

// ─── Asking for time off ────────────────────────────────────────────────────

/** The owner gets everyone's, a technician only their own. */
export function useTimeOffRequests(enabled = true) {
  return useQuery({
    queryKey: ["technicians", "requests"],
    queryFn: async () => {
      const { data } = await api.get("/technicians/time-off-requests");
      return validateOrThrow(z.array(TimeOffRequestSchema), data.data, "GET /technicians/time-off-requests");
    },
    enabled,
    staleTime: 30_000,
  });
}

export function useAskTimeOff() {
  const refresh = useRefreshTeam();
  return useMutation({
    mutationFn: async (input: { startsAt: string; endsAt: string; type: TimeOffType; note?: string }) => {
      await api.post("/technicians/time-off-requests", input);
    },
    onSuccess: refresh,
  });
}

export function useAnswerTimeOff() {
  const refresh = useRefreshTeam();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, action, reason }: { id: string; action: "approve" | "refuse" | "withdraw"; reason?: string }) => {
      await api.post(`/technicians/time-off-requests/${id}/${action}`, reason === undefined ? {} : { reason });
    },
    // Someone else may have answered it first.
    onSettled: () => {
      refresh();
      refreshBookings(queryClient);
    },
  });
}

export function useLeave(technicianId: string | undefined, year: number) {
  return useQuery({
    queryKey: ["technicians", "leave", technicianId, year],
    queryFn: async () => {
      const { data } = await api.get(`/technicians/${technicianId}/leave`, { params: { year } });
      return validateOrThrow(LeaveSchema, data.data, "GET /technicians/:id/leave");
    },
    enabled: Boolean(technicianId),
    staleTime: 60_000,
  });
}
