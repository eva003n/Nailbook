import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/lib/api";
import { validateOrThrow } from "@/lib/guards";
import { NewLinkSchema, TeamMemberSchema } from "@/lib/schemas";

const TEAM = ["team"] as const;

/** Everyone who can log in. Owner only. */
export function useTeam() {
  return useQuery({
    queryKey: TEAM,
    queryFn: async () => {
      const { data } = await api.get("/team");
      return validateOrThrow(z.array(TeamMemberSchema), data.data, "GET /team");
    },
    staleTime: 60_000,
  });
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: TEAM });
    void queryClient.invalidateQueries({ queryKey: ["technicians"] });
  };
}

export type NewMember = { role: "STAFF"; name: string; email: string; technicianId: string } | { role: "RECEPTIONIST"; name: string; email: string };

/** Answers with a token that is shown once, so it is never put in the cache. */
export function useAddMember() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (input: NewMember) => {
      const { data } = await api.post("/team", input);
      return validateOrThrow(NewLinkSchema, data.data, "POST /team");
    },
    onSuccess: refresh,
    gcTime: 0,
  });
}

export function useNewLink() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.post(`/team/${id}/link`);
      return validateOrThrow(NewLinkSchema, data.data, "POST /team/:id/link");
    },
    onSuccess: refresh,
    gcTime: 0,
  });
}

export function useUpdateMember() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, ...input }: { id: string; email?: string; isActive?: boolean }) => {
      await api.patch(`/team/${id}`, input);
    },
    onSuccess: refresh,
  });
}
