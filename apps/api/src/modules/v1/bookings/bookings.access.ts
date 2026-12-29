/**
 * What a technician may see and change.
 *
 * Everyone sees every appointment's time, service and technician. A client's
 * details, and changes to a booking, are for the owner, the front desk and the
 * technician it belongs to. Why: docs/PRODUCT_REQUIREMENTS.md, section 3.
 */
import type { NextFunction, Request, Response } from "express";
import { prisma, type Prisma } from "../../../shared/lib/index.js";
import { BookingNotFoundError, ForbiddenError } from "../../../shared/types/errors.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";
import type { withPayment } from "./bookings.service.js";

export type Viewer = Request["user"];
type FullBooking = ReturnType<typeof withPayment>;

const hidePayer = <T extends object>(payment: T) => ({ ...payment, phoneNumber: null, failureReason: null, metadata: null });

/** The owner and the front desk work with every client. A technician only with their own. */
export const seesAllClients = (viewer: Viewer): boolean => viewer.role !== "STAFF";

/** The bookings whose client the viewer may know. */
export const ownBookings = (viewer: Viewer): Prisma.BookingWhereInput =>
  seesAllClients(viewer) ? {} : { services: { some: { technician: { userId: viewer.userId } } } };

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? "";

/** The id goes too: with it, a technician could book the client for themselves and see the rest. */
export const hiddenClient = (client: { name: string }) => ({ id: null, name: firstName(client.name), phone: null, email: null });

/** Marks each booking as limited or not, and hides the client on limited ones. */
export function limitBookings(bookings: FullBooking[], viewer: Viewer, technicianId: string | null) {
  return bookings.map((b) => {
    const isOwn = technicianId !== null && b.services.some((s) => s.technicianId === technicianId);
    if (seesAllClients(viewer) || isOwn) return { ...b, limited: false };
    return {
      ...b,
      limited: true,
      customerId: null,
      customer: hiddenClient(b.customer),
      notes: null,
      metadata: null,
      payment: b.payment && hidePayer(b.payment),
      payments: b.payments.map(hidePayer),
      refunds: [],
      acceptedPolicy: null,
      statusHistory: b.statusHistory.map((h) => ({ ...h, reason: null })),
      notifications: [],
    };
  });
}

export async function forViewer(bookings: FullBooking[], viewer: Viewer) {
  const technician =
    seesAllClients(viewer) ? null : await prisma.technician.findUnique({ where: { userId: viewer.userId }, select: { id: true } });
  return limitBookings(bookings, viewer, technician?.id ?? null);
}

/** Lets the owner and front desk through, and technicians only for their own bookings. Use after `validate`. */
export const requireOwnBooking = (bookingIdOf: (req: Request) => string) =>
  asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    if (seesAllClients(req.user)) return next();
    const id = bookingIdOf(req);
    const [booking, own] = await Promise.all([
      prisma.booking.findUnique({ where: { id }, select: { deletedAt: true } }),
      prisma.booking.count({ where: { id, ...ownBookings(req.user) } }),
    ]);
    if (!booking || booking.deletedAt) throw new BookingNotFoundError();
    if (own === 0) throw new ForbiddenError("This is a colleague's booking. Ask the owner to change it");
    next();
  });
