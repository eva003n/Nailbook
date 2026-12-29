/** Shared DTOs for the booking module. */

export type ActorType = "OWNER" | "STAFF" | "CUSTOMER" | "SYSTEM";

export interface CreateBookingInput {
  customerId: string;
  serviceIds: string[];
  appointmentAt: string; // ISO 8601
  actorType: ActorType;
  actorId?: string | undefined;
  /** Leave out for "anyone available" */
  technicianId?: string | undefined;
  notes?: string | null | undefined;
  /** The version of the salon's rules the client accepted. Needed when a deposit is due */
  acceptedRules?: string | undefined;
}

export interface RescheduleBookingInput {
  id: string;
  newAppointmentAt: string;
  actorType: ActorType;
  actorId?: string | undefined;
  /** Leave out to keep the same technician */
  technicianId?: string | undefined;
  reason?: string | undefined;
}

export interface CancelBookingInput {
  id: string;
  actorType: ActorType;
  actorId?: string | undefined;
  reason?: string | undefined;
}

export interface ServiceData {
  id: string;
  name: string;
  durationMinutes: number;
  priceKes: number;
  isActive: boolean;
  deletedAt: Date | null;
}

export interface BusinessHoursData {
  id: string;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isActive: boolean;
}

export const SLOT_GRANULARITY_MINUTES = 15;
