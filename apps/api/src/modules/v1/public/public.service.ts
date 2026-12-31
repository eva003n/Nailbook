import { addDays, bookingRules, loadRules, nairobiDate } from "@nailbook/core";
import { logger, prisma } from "../../../shared/lib/index.js";
import { servicesService } from "../services/services.service.js";
import { slotsService } from "../slots/slots.service.js";
import { customersService } from "../customers/customers.service.js";
import { bookingsService } from "../bookings/bookings.service.js";
import { canRequestPrompt, isPayable, isPromptOpen, paymentsService } from "../payments/payments.service.js";
import { BookingNotFoundError, UnprocessableError } from "../../../shared/types/errors.js";

/**
 * Normalise a Kenyan mobile number to `2547XXXXXXXX` / `2541XXXXXXXX`.
 * Accepts `07…`, `01…`, `+254…`, `254…` or the bare 9 digits; returns null when invalid.
 */
export function normaliseKenyanPhone(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("254")) digits = digits.slice(3);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  const phone = `254${digits}`;
  return /^254[17]\d{8}$/.test(phone) ? phone : null;
}

const OPEN_BOOKINGS = ["PENDING", "APPROVED", "RESCHEDULED"];

type Booking = Awaited<ReturnType<typeof bookingsService.getById>>;

/** What a client may see. Ids and staff-only details stay out. */
function view(booking: Booking) {
  const payment = booking.payment;
  const deposit = booking.payments.find((p) => p.kind === "DEPOSIT");
  const isPaid = deposit?.status === "SUCCESS";
  const refundKes = booking.refunds.reduce((sum, r) => sum + r.amountKes, 0);
  const canChange = OPEN_BOOKINGS.includes(booking.status) && booking.appointmentAt > new Date();
  return {
    reference: booking.reference,
    // Old bookings that were rescheduled are confirmed bookings.
    status: booking.status === "RESCHEDULED" ? "APPROVED" : booking.status,
    paymentStatus: payment?.status ?? booking.paymentStatus,
    paymentMessage: payment && ["FAILED", "CANCELLED", "EXPIRED"].includes(payment.status) ? payment.failureReason : null,
    promptOpen: payment ? isPromptOpen(payment) : false,
    receiptNumber: payment?.mpesaReceiptNumber ?? null,
    appointmentAt: booking.appointmentAt.toISOString(),
    durationMinutes: booking.durationMinutes,
    priceKes: booking.priceKes,
    services: booking.services.map((s) => ({ name: s.serviceName })),
    technicianName: booking.services[0]?.technician?.name ?? null,
    hasEmail: Boolean(booking.customer.email),
    canPay: isPayable(booking) && (!payment || canRequestPrompt(payment)),
    canChange,
    /** After the free cancellation time, a booking with a deposit is rescheduled by phone */
    canReschedule: canChange && !isTooLate(booking),
    /** What the next payment is for */
    amountDueKes: payment && payment.status !== "SUCCESS" && payment.status !== "REFUNDED" ? payment.amountKes : 0,
    deposit: deposit
      ? {
          amountKes: deposit.amountKes,
          isPaid,
          isKept: booking.depositKept,
          /** Pay before this, or the time is freed. Null once paid */
          payBy: booking.status === "PENDING" ? (booking.holdExpiresAt?.toISOString() ?? null) : null,
          hasExpired: booking.status === "CANCELLED" && booking.holdExpiresAt !== null,
          freeCancelUntil: booking.freeCancelUntil?.toISOString() ?? null,
          /** Cancelling now would cost the client their deposit */
          lostIfCancelled: isPaid && canChange && isTooLate(booking),
        }
      : null,
    refund: refundKes > 0 ? { amountKes: refundKes, isPaid: booking.refunds.every((r) => r.status === "PAID") } : null,
  };
}

/** Exactly on the limit is still free. Without a deposit there is nothing to lose. */
const isTooLate = (booking: Booking): boolean =>
  booking.depositKes > 0 && booking.freeCancelUntil !== null && booking.freeCancelUntil < new Date();

/**
 * Loads a booking by reference and checks the phone belongs to its client.
 * A mismatch is reported as "not found" so references cannot be probed.
 */
async function getOwnedBooking(reference: string, phone: string): Promise<Booking> {
  const normalised = normaliseKenyanPhone(phone);
  const booking = await bookingsService.getByReference(reference.trim().toUpperCase()).catch((error: unknown) => {
    if (error instanceof BookingNotFoundError) return null;
    throw error;
  });
  if (!booking?.customerId || !normalised || booking.customer.phone !== normalised) throw new BookingNotFoundError();
  return booking;
}

/** The salon's limits for the website. Staff can book sooner and further ahead. */
async function assertClientTime(appointmentAt: string) {
  const { minimumNoticeMinutes } = await loadRules(prisma);
  const at = Date.parse(appointmentAt);
  if (at < Date.now() + minimumNoticeMinutes * 60_000) {
    throw new UnprocessableError("INVALID_APPOINTMENT_AT", `Pick a time at least ${inWords(minimumNoticeMinutes)} from now`);
  }
  await assertClientDate(nairobiDate(new Date(at)));
}

function inWords(minutes: number): string {
  if (minutes % 60 !== 0 || minutes === 0) return `${minutes} minutes`;
  return minutes === 60 ? "1 hour" : `${minutes / 60} hours`;
}

async function assertClientDate(date: string) {
  const { maxAdvanceDays } = await loadRules(prisma);
  if (date > addDays(nairobiDate(), maxAdvanceDays)) {
    throw new UnprocessableError("TOO_FAR_AHEAD", `You can book up to ${maxAdvanceDays} days ahead`);
  }
}

export const publicService = {
  async listServices() {
    const services = await servicesService.list(false);
    return services.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      category: s.category,
      priceKes: s.priceKes,
      durationMinutes: s.durationMinutes,
    }));
  },

  /** What a client must know before booking, and the version they accept. */
  async getBookingRules() {
    const rules = await loadRules(prisma);
    const { version, text } = bookingRules(rules);
    const { depositsEnabled, depositPercent, holdMinutes, freeCancelHours, minimumNoticeMinutes, maxAdvanceDays } = rules;
    return {
      depositsEnabled, depositPercent, holdMinutes, freeCancelHours, minimumNoticeMinutes, maxAdvanceDays,
      version, text: depositsEnabled ? text.split("\n") : [],
    };
  },

  /** Names and skills only. */
  async listTechnicians() {
    const technicians = await prisma.technician.findMany({
      where: { isActive: true },
      select: { id: true, name: true, skills: { select: { serviceId: true } } },
      orderBy: { sortOrder: "asc" },
    });
    return technicians.map((t) => ({ id: t.id, name: t.name, serviceIds: t.skills.map((s) => s.serviceId) }));
  },

  async getAvailability(date: string, serviceIds: string, technicianId?: string) {
    await assertClientDate(date);
    return slotsService.getAvailableSlots(date, serviceIds, { technicianId, online: true });
  },

  async createBooking(input: {
    name: string;
    phone: string;
    email?: string | undefined;
    serviceIds: string[];
    technicianId?: string | undefined;
    appointmentAt: string;
    notes?: string | undefined;
    acceptedRules?: string | undefined;
  }) {
    const phone = normaliseKenyanPhone(input.phone);
    if (!phone) throw new UnprocessableError("INVALID_PHONE", "Enter a valid Kenyan mobile number");
    await assertClientTime(input.appointmentAt);

    const customer = await customersService.findOrCreate(phone, input.name.trim(), input.email || undefined);
    const booking = await bookingsService.create({
      customerId: customer.id,
      serviceIds: input.serviceIds,
      technicianId: input.technicianId,
      appointmentAt: input.appointmentAt,
      notes: input.notes,
      acceptedRules: input.acceptedRules,
      actor: { type: "CUSTOMER" },
    });
    if (!booking.holdExpiresAt) return view(booking);
    // The booking is saved. If the prompt can't be sent, the client can press Pay again.
    await paymentsService.initiateStkPush(booking.id, phone).catch((error: unknown) => {
      logger.error({ event: "deposit.prompt_failed", bookingId: booking.id, error: String(error) }, "Could not ask for the deposit");
    });
    return view(await bookingsService.getById(booking.id));
  },

  async getBooking(reference: string, phone: string) {
    return view(await getOwnedBooking(reference, phone));
  },

  /** Free times for rescheduling a booking: same services, length and technician. */
  async getRescheduleTimes(reference: string, phone: string, date: string) {
    await assertClientDate(date);
    const booking = await getOwnedBooking(reference, phone);
    const technicianId = booking.services[0]?.technician?.id;
    return slotsService.getAvailableSlots(date, booking.services.map((s) => s.serviceId).join(","), {
      online: true, technicianId, excludeBookingId: booking.id, durationMinutes: booking.durationMinutes,
    });
  },

  async rescheduleBooking(reference: string, phone: string, appointmentAt: string) {
    const booking = await getOwnedBooking(reference, phone);
    assertCanChange(booking);
    if (isTooLate(booking)) {
      throw new UnprocessableError("TOO_LATE_TO_RESCHEDULE", "It is too close to your visit to reschedule online. Please call the salon");
    }
    await assertClientTime(appointmentAt);
    return view(await bookingsService.reschedule(booking.id, { appointmentAt }, { type: "CUSTOMER" }));
  },

  async cancelBooking(reference: string, phone: string, reason?: string) {
    const booking = await getOwnedBooking(reference, phone);
    assertCanChange(booking);
    return view(await bookingsService.cancel(booking.id, { type: "CUSTOMER" }, reason));
  },

  async payBooking(reference: string, phone: string, payerPhone: string) {
    const booking = await getOwnedBooking(reference, phone);
    const mpesaPhone = normaliseKenyanPhone(payerPhone);
    if (!mpesaPhone) throw new UnprocessableError("INVALID_PHONE", "Enter a valid M-Pesa number");
    await paymentsService.initiateStkPush(booking.id, mpesaPhone);
    // Only what the website needs; payment ids stay internal.
    return { status: "PENDING" as const, amountKes: booking.payment?.amountKes ?? booking.priceKes };
  },
};

function assertCanChange(booking: Booking) {
  if (booking.appointmentAt <= new Date()) {
    throw new UnprocessableError("APPOINTMENT_STARTED", "This appointment has already started. Please call the salon");
  }
}
