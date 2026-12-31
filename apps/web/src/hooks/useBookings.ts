import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, type PaginationMeta } from "@/lib/api";
import { emitSSE } from "@/lib/sse";
import type { SSEEventName } from "@/lib/sse/mock";
import { validateOrThrow } from "@/lib/guards";
import { BookingSchema, PaginatedBookingsSchema, type Booking, type BookingFilters } from "@/lib/schemas";

export interface BookingsResult {
  data: Booking[];
  meta?: PaginationMeta;
}

export const bookingKeys = {
  all: ["bookings"] as const,
  list: (filters: BookingFilters) => ["bookings", "list", filters] as const,
  detail: (id: string) => ["bookings", "detail", id] as const,
};

/** Everything a booking or payment change can affect. */
const RELATED = [bookingKeys.all, ["dashboard"], ["calendar"], ["slots"], ["customers"], ["payments"], ["walk-ins"]];

export function refreshBookings(queryClient: QueryClient) {
  for (const queryKey of RELATED) void queryClient.invalidateQueries({ queryKey });
}

export function useBookings(filters: BookingFilters, enabled = true) {
  return useQuery<BookingsResult>({
    queryKey: bookingKeys.list(filters),
    queryFn: async () => {
      const { data } = await api.get("/bookings", { params: filters });
      return validateOrThrow(PaginatedBookingsSchema, data, "GET /bookings");
    },
    enabled,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
}

export function useBooking(id: string) {
  return useQuery<Booking>({
    queryKey: bookingKeys.detail(id),
    queryFn: async () => {
      const { data } = await api.get(`/bookings/${id}`);
      return validateOrThrow(BookingSchema, data.data, "GET /bookings/:id");
    },
    staleTime: 30_000,
  });
}

function useBookingChange<Input>(send: (input: Input) => Promise<{ data: { data: unknown } }>, event: SSEEventName) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Input) => {
      const { data } = await send(input);
      return validateOrThrow(BookingSchema, data.data, event);
    },
    onSuccess: (booking) => {
      queryClient.setQueryData(bookingKeys.detail(booking.id), booking);
      refreshBookings(queryClient);
      emitSSE(event);
    },
    // Someone else may have changed it first, so show what is really there.
    onError: () => refreshBookings(queryClient),
  });
}

export const useApproveBooking = () =>
  useBookingChange((id: string) => api.post(`/bookings/${id}/approve`, {}), "booking.approved");

export const useCancelBooking = () =>
  useBookingChange(
    ({ id, reason }: { id: string; reason?: string }) => api.post(`/bookings/${id}/cancel`, { reason }),
    "booking.cancelled",
  );

export const useRescheduleBooking = () =>
  useBookingChange(
    ({ id, ...change }: { id: string; appointmentAt: string; technicianId?: string }) => api.post(`/bookings/${id}/reschedule`, change),
    "booking.rescheduled",
  );

/** Texts the client. The booking keeps its time. */
export const useTellDelay = () =>
  useBookingChange(({ id, minutes }: { id: string; minutes: number }) => api.post(`/bookings/${id}/delay`, { minutes }), "booking.updated");

/** The client came, so they no longer show as late. */
export const useMarkArrived = () => useBookingChange((id: string) => api.post(`/bookings/${id}/arrived`, {}), "booking.updated");

export const useMarkNoShow = () => useBookingChange((id: string) => api.post(`/bookings/${id}/no-show`, {}), "booking.updated");

export const useCompleteBooking = () => useBookingChange((id: string) => api.post(`/bookings/${id}/complete`, {}), "booking.updated");

export const useMarkPaid = () =>
  useBookingChange((id: string) => api.post(`/bookings/${id}/mark-paid`, { method: "CASH" }), "payment.completed");

export const useUpdateNotes = () =>
  useBookingChange(({ id, notes }: { id: string; notes: string | null }) => api.patch(`/bookings/${id}`, { notes }), "booking.updated");

export function useSendPaymentRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { bookingId: string; phoneNumber: string }) => {
      await api.post("/payments/stk-push", input, {
        // One key per press: a second press is a new prompt, a network retry is not.
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
    },
    onSettled: () => refreshBookings(queryClient),
  });
}

export function useDeleteBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/bookings/${id}`);
    },
    onSuccess: () => refreshBookings(queryClient),
  });
}

export interface NewBooking {
  customerId?: string;
  newCustomer?: { name: string; phone: string; email?: string };
  serviceIds: string[];
  appointmentAt: string;
  technicianId?: string;
  notes?: string;
}

export const useCreateBooking = () =>
  useBookingChange(async ({ newCustomer, customerId, ...booking }: NewBooking) => {
    let id = customerId;
    if (!id && newCustomer) {
      const { data } = await api.post("/customers", newCustomer);
      id = data.data.id;
    }
    return api.post("/bookings", { ...booking, customerId: id });
  }, "booking.created");
