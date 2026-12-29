import { getAvailableSlots, getRecommendedSlots, SalonClosedError, type TimePeriod } from "@nailbook/core";
import { prisma } from "../../../shared/lib/index.js";
import { BusinessClosedError, ServiceNotFoundError } from "../../../shared/types/errors.js";

export interface SlotOptions {
  /** Leave out for "anyone available" */
  technicianId?: string | undefined;
  /** When rescheduling a booking: its own time counts as free */
  excludeBookingId?: string | undefined;
  durationMinutes?: number;
  /** Booked by a client, so the website's limits apply */
  online?: boolean;
}

export const slotsService = {
  async getAvailableSlots(date: string, serviceIds: string, options: SlotOptions = {}) {
    try {
      return await getAvailableSlots(prisma, date, serviceIds, options);
    } catch (error) {
      if (error instanceof SalonClosedError) throw new BusinessClosedError();
      if (error instanceof Error && error.message === "Service not found") throw new ServiceNotFoundError();
      throw error;
    }
  },

  async getRecommendedSlots(date: string, serviceIds: string, timePeriod: TimePeriod, options: SlotOptions = {}) {
    const availability = await this.getAvailableSlots(date, serviceIds, options);
    const recommended = getRecommendedSlots({
      slots: availability.slots.filter((s) => s.available),
      timePeriod,
      maxResults: 10,
    });
    return {
      ...availability,
      recommendedSlots: recommended.slots,
      timePeriod: recommended.timePeriod,
      totalInPeriod: recommended.totalInPeriod,
      truncated: recommended.truncated,
    };
  },
};
