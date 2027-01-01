import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/lib/api";
import { apiErrorCode } from "@/lib/apiError";
import { validateOrThrow } from "@/lib/guards";
import {
  AvailableSlotsResponseSchema,
  PublicBookingRulesSchema,
  PublicBookingSchema,
  PublicServiceSchema,
  PublicTechnicianSchema,
  type AvailableSlotsResponse,
} from "@/lib/schemas";

/** Services with prices, for the home page and the booking flow. */
export function usePublicServices() {
  return useQuery({
    queryKey: ["public", "services"],
    queryFn: async () => {
      const { data } = await api.get("/public/services");
      return validateOrThrow(z.array(PublicServiceSchema), data.data, "public services");
    },
    staleTime: 10 * 60_000,
  });
}

/** Deposit, cancelling and how far ahead clients can book. Asked again on every visit, because the owner can change them at any time. */
export function usePublicBookingRules() {
  return useQuery({
    queryKey: ["public", "booking-rules"],
    queryFn: async () => {
      const { data } = await api.get("/public/booking-rules");
      return validateOrThrow(PublicBookingRulesSchema, data.data, "public booking rules");
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

export function usePublicTechnicians() {
  return useQuery({
    queryKey: ["public", "technicians"],
    queryFn: async () => {
      const { data } = await api.get("/public/technicians");
      return validateOrThrow(z.array(PublicTechnicianSchema), data.data, "public technicians");
    },
    staleTime: 10 * 60_000,
  });
}

/** Where free times come from: a new booking, or one being rescheduled. */
export type TimesSource =
  | { kind: "new"; serviceIds: string[]; technicianId?: string }
  | { kind: "reschedule"; reference: string; phone: string };

function timesRequest(source: TimesSource, date: string) {
  return source.kind === "new"
    ? api.get("/public/slots/availability", { params: { date, serviceIds: source.serviceIds.join(","), technicianId: source.technicianId } })
    : api.get(`/public/bookings/${encodeURIComponent(source.reference)}/times`, { params: { date, phone: source.phone } });
}

const CLOSED_DAY: Pick<AvailableSlotsResponse, "slots" | "totalSlots" | "availableSlots"> = { slots: [], totalSlots: 0, availableSlots: 0 };

/** Free times for a few days at once, so each day can say Free, Full or Closed. */
export function useFreeTimes(source: TimesSource, days: string[]) {
  return useQueries({
    queries: days.map((date) => ({
      queryKey: ["public", "times", source, date],
      queryFn: async (): Promise<typeof CLOSED_DAY> => {
        try {
          const { data } = await timesRequest(source, date);
          return validateOrThrow(AvailableSlotsResponseSchema, data.data, "public times");
        } catch (error) {
          if (apiErrorCode(error) === "BUSINESS_CLOSED") return CLOSED_DAY;
          throw error;
        }
      },
      staleTime: 30_000,
      retry: 1,
    })),
  });
}

export interface PublicBookingInput {
  name: string;
  phone: string;
  email?: string;
  serviceIds: string[];
  technicianId?: string;
  appointmentAt: string;
  notes?: string;
  consent: true;
  /** The version of the deposit rules the client ticked */
  acceptedRules?: string;
}

export function useCreatePublicBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: PublicBookingInput) => {
      const { data } = await api.post("/public/bookings", input);
      return validateOrThrow(PublicBookingSchema, data.data, "public booking");
    },
    onSuccess: (booking, { phone }) => queryClient.setQueryData(bookingKey({ reference: booking.reference, phone }), booking),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["public", "times"] }),
  });
}

export interface Lookup {
  reference: string;
  phone: string;
}

const bookingKey = ({ reference, phone }: Lookup) => ["public", "booking", reference, phone];

/** Checks again every few seconds while the client is paying, or their time is held for a deposit. */
export function usePublicBooking(lookup: Lookup | null) {
  return useQuery({
    queryKey: bookingKey(lookup ?? { reference: "", phone: "" }),
    queryFn: async () => {
      const { data } = await api.get(`/public/bookings/${encodeURIComponent(lookup?.reference ?? "")}`, { params: { phone: lookup?.phone } });
      return validateOrThrow(PublicBookingSchema, data.data, "public booking status");
    },
    enabled: lookup !== null,
    retry: false,
    refetchInterval: (query) => (query.state.data?.promptOpen || query.state.data?.deposit?.payBy ? 5000 : false),
  });
}

function useOwnBookingChange<Input>(lookup: Lookup, path: string, headers?: () => Record<string, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Input) => {
      await api.post(`/public/bookings/${encodeURIComponent(lookup.reference)}/${path}`, { phone: lookup.phone, ...input }, { headers: headers?.() });
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: bookingKey(lookup) }),
        queryClient.invalidateQueries({ queryKey: ["public", "times"] }),
      ]),
  });
}

export const useRescheduleOwnBooking = (lookup: Lookup) => useOwnBookingChange<{ appointmentAt: string }>(lookup, "reschedule");
export const useCancelOwnBooking = (lookup: Lookup) => useOwnBookingChange<{ reason?: string }>(lookup, "cancel");
/** A fresh key per press: a second press is a new prompt, a network retry is not. */
export const usePayOwnBooking = (lookup: Lookup) =>
  useOwnBookingChange<{ phoneNumber: string }>(lookup, "pay", () => ({ "Idempotency-Key": crypto.randomUUID() }));
