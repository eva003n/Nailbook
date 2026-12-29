import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/lib/api";
import { validateOrThrow } from "@/lib/guards";
import { PaginatedPaymentsSchema, RefundSchema } from "@/lib/schemas";
import { refreshBookings } from "@/hooks/useBookings";

export interface PaymentFilters {
  /** One or more statuses, separated by commas */
  status?: string;
  kind?: "DEPOSIT" | "BALANCE" | "FULL";
  search?: string;
  page?: number;
  limit?: number;
}

export function usePayments(filters: PaymentFilters) {
  return useQuery({
    queryKey: ["payments", "list", filters],
    queryFn: async () => {
      const { data } = await api.get("/payments", { params: filters });
      return validateOrThrow(PaginatedPaymentsSchema, data, "GET /payments");
    },
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
}

/** Money the salon still has to send back, oldest first. */
export function useRefundsDue() {
  return useQuery({
    queryKey: ["payments", "refunds"],
    queryFn: async () => {
      const { data } = await api.get("/payments/refunds", { params: { status: "DUE" } });
      return validateOrThrow(z.array(RefundSchema), data.data, "GET /payments/refunds");
    },
    staleTime: 30_000,
  });
}

/** Records money the owner has already sent back. It doesn't send any. */
export function useRecordRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ paymentId, reason }: { paymentId: string; reason?: string }) => {
      await api.post(`/payments/${paymentId}/refund`, { reason });
    },
    onSettled: () => refreshBookings(queryClient),
  });
}
