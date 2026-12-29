import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { validateOrThrow } from "@/lib/guards";
import { NotificationListSchema, UnreadCountSchema } from "@/lib/notification-schemas";

const ALL = ["notifications"] as const;

export function useNotifications() {
  return useQuery({
    queryKey: [...ALL, "list"],
    queryFn: async () => {
      const { data } = await api.get("/notifications", { params: { limit: 50 } });
      return validateOrThrow(NotificationListSchema, data, "GET /notifications").data;
    },
    staleTime: 30_000,
  });
}

/** Client messages that couldn't be sent. Owner only. */
export function useUnsentMessages(enabled: boolean) {
  return useQuery({
    queryKey: [...ALL, "unsent"],
    queryFn: async () => {
      const { data } = await api.get("/notifications/dead-letters", { params: { limit: 20 } });
      return validateOrThrow(NotificationListSchema, data, "GET /notifications/dead-letters").data;
    },
    enabled,
    staleTime: 30_000,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: [...ALL, "unread-count"],
    queryFn: async () => {
      const { data } = await api.get("/notifications/unread-count");
      return validateOrThrow(UnreadCountSchema, data.data, "GET /notifications/unread-count");
    },
    staleTime: 30_000,
  });
}

function useNotificationChange<Input>(send: (input: Input) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: send, onSuccess: () => queryClient.invalidateQueries({ queryKey: ALL }) });
}

export const useMarkAsRead = () => useNotificationChange((id: string) => api.patch(`/notifications/${id}/read`));
export const useMarkAllAsRead = () => useNotificationChange<void>(() => api.patch("/notifications/read-all"));
export const useSendAgain = () => useNotificationChange((id: string) => api.post(`/notifications/${id}/retry`));
