import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useUiStore } from "@/store/ui.store";
import { connectSSE, disconnectSSE, subscribeSSE } from "@/lib/sse";
import type { SSEEventName } from "@/lib/sse/mock";
import { refreshBookings } from "@/hooks/useBookings";
import api from "@/lib/api";

const BOOKING_EVENTS: SSEEventName[] = [
  "booking.created",
  "booking.approved",
  "booking.rescheduled",
  "booking.updated",
  "booking.cancelled",
  "payment.completed",
];

/** Keeps open screens current when something changes on another device. */
export function useSSE() {
  const queryClient = useQueryClient();
  const setSseBannerVisible = useUiStore((s) => s.setSseBannerVisible);

  useEffect(() => {
    connectSSE(setSseBannerVisible);

    const unsubscribe = [
      subscribeSSE("ping", () => {
        void api.head("/events").catch(() => undefined);
      }),
      ...BOOKING_EVENTS.map((event) => subscribeSSE(event, () => refreshBookings(queryClient))),
      subscribeSSE("technicians.changed", () => {
        for (const key of ["technicians", "calendar", "slots", "walk-ins"]) void queryClient.invalidateQueries({ queryKey: [key] });
      }),
      // Starting or leaving changes everyone else's wait.
      subscribeSSE("walk-ins.changed", () => {
        void queryClient.invalidateQueries({ queryKey: ["walk-ins"] });
      }),
      subscribeSSE("notification.new", () => {
        void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      }),
    ];

    return () => {
      for (const stop of unsubscribe) stop();
      disconnectSSE();
    };
  }, [queryClient, setSseBannerVisible]);
}
