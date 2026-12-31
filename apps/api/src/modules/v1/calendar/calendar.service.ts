import { nairobiDayBounds } from "@nailbook/core";
import { prisma } from "../../../shared/lib/index.js";
import { clientOf, WALK_IN_CONTACT } from "../bookings/bookings.client.js";
import { hiddenClient, seesAllClients, type Viewer } from "../bookings/bookings.access.js";
import { seesReasons } from "../technicians/technicians.service.js";

export const calendarService = {
  /**
   * One Nairobi day: every technician with their hours, break, bookings and
   * time off. Technicians don't see who a colleague's client is.
   */
  async getDay(date: string, viewer: Viewer) {
    const { start, end } = nairobiDayBounds(date);
    const dayOfWeek = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    const today = { isActive: true, startsAt: { lt: end }, busyUntil: { gt: start } };

    const [salon, technicians] = await Promise.all([
      prisma.businessHours.findUnique({ where: { dayOfWeek } }),
      prisma.technician.findMany({
        // Someone who has left still shows while they have bookings that day.
        where: { OR: [{ isActive: true }, { calendarEntries: { some: today } }] },
        include: {
          workingHours: { where: { dayOfWeek } },
          dayChanges: { where: { date } },
          calendarEntries: {
            where: today,
            orderBy: { startsAt: "asc" },
            include: {
              booking: {
                select: {
                  id: true, reference: true, status: true, paymentStatus: true, priceKes: true, notes: true,
                  holdExpiresAt: true, payments: { where: { kind: "DEPOSIT", status: "SUCCESS" }, select: { id: true } },
                  arrivedAt: true,
                  walkIn: WALK_IN_CONTACT,
                  customer: { select: { id: true, name: true, phone: true } },
                  services: { select: { serviceName: true, service: { select: { category: true } } }, orderBy: { position: "asc" } },
                },
              },
            },
          },
        },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    return {
      date,
      salon: { isOpen: salon?.isActive ?? false, openTime: salon?.openTime ?? null, closeTime: salon?.closeTime ?? null },
      technicians: technicians.map((t) => {
        const hours = t.dayChanges[0] ?? t.workingHours[0]; // a changed day wins over the normal week
        const isLimited = !seesAllClients(viewer) && t.userId !== viewer.userId;
        return {
          id: t.id,
          name: t.name,
          userId: t.userId,
          hours: hours?.isWorking
            ? { startTime: hours.startTime, endTime: hours.endTime, breakStart: hours.breakStart, breakEnd: hours.breakEnd }
            : null,
          entries: t.calendarEntries.map((e) => ({
            id: e.id,
            kind: e.kind,
            startsAt: e.startsAt.toISOString(),
            endsAt: e.endsAt.toISOString(),
            busyUntil: e.busyUntil.toISOString(),
            note: seesReasons(viewer, t.userId) ? e.note : null,
            booking: e.booking && {
              id: e.booking.id,
              reference: e.booking.reference,
              status: e.booking.status,
              paymentStatus: e.booking.paymentStatus,
              priceKes: e.booking.priceKes,
              depositPaid: e.booking.payments.length > 0,
              awaitingDeposit: e.booking.status === "PENDING" && e.booking.holdExpiresAt !== null,
              limited: isLimited,
              notes: isLimited ? null : e.booking.notes,
              arrivedAt: e.booking.arrivedAt?.toISOString() ?? null,
              customer: isLimited ? hiddenClient(clientOf(e.booking)) : clientOf(e.booking),
              services: e.booking.services.map((s) => ({ name: s.serviceName, category: s.service.category })),
            },
          })),
        };
      }),
    };
  },
};
