/** Everything that makes one day differ from a technician's normal week. */
import {
  findFreeTechnicians, fromNairobi, loadRules, nairobiDate, nairobiDayBounds, nairobiWeekday, SalonClosedError,
  type DatabaseTransaction,
} from "@nailbook/core";
import { clientOf, WALK_IN_CONTACT } from "../bookings/bookings.client.js";
import { prisma, type Prisma } from "../../../shared/lib/index.js";
import { publishEvent } from "../../../shared/lib/events.js";
import { ConflictError, NotFoundError, UnprocessableError } from "../../../shared/types/errors.js";
import type { Viewer } from "../bookings/bookings.access.js";
import { countDaysOff } from "./leave.js";
import {
  affectedBookings, blockCalendar, seesReasons, techniciansService, warnFirst, type DayHours,
} from "./technicians.service.js";

type TimeOffType = "LEAVE" | "SICK" | "OTHER";
export type DayChangeInput = { [K in keyof DayHours]?: DayHours[K] | undefined } & { isWorking: boolean };

const OPEN = ["PENDING", "APPROVED", "RESCHEDULED"] as const;
const actorOf = ({ role, userId }: Viewer) => ({ actorType: role === "OWNER" ? ("OWNER" as const) : ("STAFF" as const), actorId: userId });

const audit = (tx: DatabaseTransaction, entityId: string, action: string, viewer: Viewer, after: Prisma.InputJsonObject) =>
  tx.auditLog.create({ data: { entityType: "Technician", entityId, action, ...actorOf(viewer), after } });

function assertNotPast(date: string) {
  if (date < nairobiDate()) throw new UnprocessableError("DATE_IN_PAST", "Pick today or a later date");
}

/** The technician this person is. */
async function ownTechnician(viewer: Viewer) {
  const technician = await prisma.technician.findUnique({ where: { userId: viewer.userId } });
  if (!technician?.isActive) throw new NotFoundError("Technician");
  return technician;
}

const REQUEST_INCLUDE = { technician: { select: { id: true, name: true } } } as const;

export const calendarChangesService = {
  // ─── One date ───────────────────────────────────────────────

  /** Other hours, an extra day, or not working, on one date. */
  async setDay(id: string, date: string, input: DayChangeInput, confirmed: boolean, viewer: Viewer) {
    assertNotPast(date);
    const technician = await techniciansService.getById(id, viewer);
    const dayOfWeek = nairobiWeekday(fromNairobi(date));
    const salon = await prisma.businessHours.findUnique({ where: { dayOfWeek } });
    const normal = technician.workingHours.find((d) => d.dayOfWeek === dayOfWeek);
    if (input.isWorking && !salon?.isActive) {
      throw new UnprocessableError("SALON_CLOSED", "The salon is closed that day. Change the opening hours first");
    }
    const day = {
      startTime: input.startTime ?? normal?.startTime ?? salon?.openTime ?? "08:00",
      endTime: input.endTime ?? normal?.endTime ?? salon?.closeTime ?? "17:00",
      breakStart: input.breakStart ?? null,
      breakEnd: input.breakEnd ?? null,
      isWorking: input.isWorking,
    };
    await warnFirst(await affectedBookings(id, { day: { date, hours: day } }), confirmed);
    await prisma.$transaction(async (tx) => {
      // The same lock a booking takes, so hours can't change halfway through one.
      await tx.$queryRaw`SELECT "id" FROM "technicians" WHERE "id" = ${id} FOR UPDATE`;
      await tx.technicianDayChange.upsert({
        where: { technicianId_date: { technicianId: id, date } }, update: day, create: { technicianId: id, date, ...day },
      });
      if (day.isWorking) await this.endSickDay(tx, id, date);
      await audit(tx, id, "technician.day_changed", viewer, { date, ...day });
    });
    await publishEvent("technicians.changed", { technicianId: id });
    return techniciansService.getById(id, viewer);
  },

  /** Back to the normal week. */
  async clearDay(id: string, date: string, confirmed: boolean, viewer: Viewer) {
    const technician = await techniciansService.getById(id, viewer);
    const normal = technician.workingHours.find((d) => d.dayOfWeek === nairobiWeekday(fromNairobi(date)));
    await warnFirst(await affectedBookings(id, { day: { date, hours: normal } }), confirmed);
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "technicians" WHERE "id" = ${id} FOR UPDATE`;
      const { count } = await tx.technicianDayChange.deleteMany({ where: { technicianId: id, date } });
      if (count === 0) throw new NotFoundError("Changed day");
      await this.endSickDay(tx, id, date);
      await audit(tx, id, "technician.day_restored", viewer, { date });
    });
    await publishEvent("technicians.changed", { technicianId: id });
    return techniciansService.getById(id, viewer);
  },

  // ─── Sick today ─────────────────────────────────────────────

  /**
   * Stops new bookings at once, and changes none of the existing ones. That is
   * why it is a changed day: time off can't be saved over a booking.
   */
  async markSick(id: string, date: string, viewer: Viewer) {
    assertNotPast(date);
    const technician = await techniciansService.getById(id, viewer);
    const normal = technician.workingHours.find((d) => d.dayOfWeek === nairobiWeekday(fromNairobi(date)));
    const hours = { startTime: normal?.startTime ?? "08:00", endTime: normal?.endTime ?? "17:00", breakStart: null, breakEnd: null, isWorking: false };
    const { start, end } = nairobiDayBounds(date);
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "technicians" WHERE "id" = ${id} FOR UPDATE`;
      await tx.technicianDayChange.upsert({
        where: { technicianId_date: { technicianId: id, date } }, update: hours, create: { technicianId: id, date, ...hours },
      });
      await this.endSickDay(tx, id, date); // pressing it twice records one day
      await tx.timeOffRequest.create({
        data: {
          technicianId: id, type: "SICK", status: "APPROVED", startsAt: start, endsAt: end, answeredById: viewer.userId, answeredAt: new Date(),
        },
      });
      await audit(tx, id, "technician.off_today", viewer, { date });
    });
    await publishEvent("technicians.changed", { technicianId: id });
    return this.cover(id, date);
  },

  async endSickDay(tx: DatabaseTransaction, technicianId: string, date: string) {
    await tx.timeOffRequest.updateMany({
      where: { technicianId, type: "SICK", status: "APPROVED", calendarEntryId: null, startsAt: nairobiDayBounds(date).start },
      data: { status: "WITHDRAWN" },
    });
  },

  /** Bookings still to come that day, and which colleagues could take each one whole. */
  async cover(id: string, date: string) {
    const technician = await prisma.technician.findUnique({ where: { id }, select: { id: true, name: true } });
    if (!technician) throw new NotFoundError("Technician");
    const { start, end } = nairobiDayBounds(date);
    const [rules, entries] = await Promise.all([
      loadRules(prisma),
      prisma.calendarEntry.findMany({
        where: {
          technicianId: id, isActive: true, startsAt: { gte: new Date(Math.max(start.getTime(), Date.now())), lt: end },
          booking: { status: { in: [...OPEN] }, deletedAt: null },
        },
        include: { booking: { include: { customer: true, walkIn: WALK_IN_CONTACT, services: { orderBy: { position: "asc" } } } } },
        orderBy: { startsAt: "asc" },
      }),
    ]);
    const bookings = await Promise.all(entries.flatMap(({ booking: b }) => b ? [b] : []).map(async (b) => {
      const free = await findFreeTechnicians(prisma, b.appointmentAt, b.durationMinutes, b.services.map((s) => s.serviceId), { rules })
        .catch((error: unknown) => {
          if (error instanceof SalonClosedError) return []; // nobody works then
          throw error;
        });
      return {
        id: b.id, reference: b.reference, status: b.status, appointmentAt: b.appointmentAt.toISOString(), durationMinutes: b.durationMinutes,
        customer: clientOf(b),
        services: b.services.map((s) => s.serviceName),
        freeTechnicians: free.filter((t) => t.id !== id).map(({ id: technicianId, name }) => ({ id: technicianId, name })),
      };
    }));
    return { technician, date, bookings };
  },

  // ─── Asking for time off ────────────────────────────────────

  /** The owner sees every request, a technician only their own. */
  async listRequests(viewer: Viewer, status?: "WAITING" | "APPROVED" | "REFUSED" | "WITHDRAWN") {
    const where: Prisma.TimeOffRequestWhereInput = viewer.role === "OWNER" ? {} : { technician: { userId: viewer.userId } };
    return prisma.timeOffRequest.findMany({
      where: { ...where, ...(status ? { status } : {}) }, include: REQUEST_INCLUDE, orderBy: { startsAt: "desc" }, take: 200,
    });
  },

  async ask(input: { startsAt: string; endsAt: string; type: TimeOffType; note?: string | undefined }, viewer: Viewer) {
    const technician = await ownTechnician(viewer);
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (endsAt <= startsAt) throw new UnprocessableError("INVALID_TIME_OFF", "The end must be after the start");
    if (endsAt <= new Date()) throw new UnprocessableError("INVALID_TIME_OFF", "Pick a time in the future");
    const request = await prisma.$transaction(async (tx) => {
      const created = await tx.timeOffRequest.create({
        data: { technicianId: technician.id, type: input.type, startsAt, endsAt, note: input.note ?? null }, include: REQUEST_INCLUDE,
      });
      await audit(tx, technician.id, "time_off.asked", viewer, { requestId: created.id });
      return created;
    });
    await publishEvent("technicians.changed", { technicianId: technician.id });
    return request;
  },

  async withdraw(requestId: string, viewer: Viewer) {
    const technician = await ownTechnician(viewer);
    return this.answer(requestId, "WITHDRAWN", viewer, { technicianId: technician.id });
  },

  async refuse(requestId: string, reason: string, viewer: Viewer) {
    return this.answer(requestId, "REFUSED", viewer, { reason });
  },

  /** Blocks the calendar. Refused, with a list, while there are bookings in the way. */
  async approve(requestId: string, viewer: Viewer) {
    return this.answer(requestId, "APPROVED", viewer, {});
  },

  async answer(
    requestId: string, status: "APPROVED" | "REFUSED" | "WITHDRAWN", viewer: Viewer, options: { reason?: string; technicianId?: string },
  ) {
    const request = await prisma.timeOffRequest.findFirst({
      where: { id: requestId, ...(options.technicianId ? { technicianId: options.technicianId } : {}) },
    });
    if (!request) throw new NotFoundError("Time off request");
    const save = async (tx: DatabaseTransaction, calendarEntryId: string | null) => {
      const { count } = await tx.timeOffRequest.updateMany({
        where: { id: requestId, status: "WAITING" },
        data: {
          status, calendarEntryId, answer: options.reason ?? null,
          ...(status === "WITHDRAWN" ? {} : { answeredById: viewer.userId, answeredAt: new Date() }),
        },
      });
      if (count === 0) throw new ConflictError("ALREADY_ANSWERED", "This request was already answered or withdrawn");
      await audit(tx, request.technicianId, `time_off.${status.toLowerCase()}`, viewer, { requestId });
    };
    if (status === "APPROVED") await blockCalendar(request.technicianId, request, save);
    else await prisma.$transaction((tx) => save(tx, null));
    await publishEvent("technicians.changed", { technicianId: request.technicianId });
    return prisma.timeOffRequest.findUniqueOrThrow({ where: { id: requestId }, include: REQUEST_INCLUDE });
  },

  // ─── Leave ──────────────────────────────────────────────────

  /** Leave days left in a calendar year. Sick days are counted apart. */
  async leave(id: string, year: number, viewer: Viewer) {
    const technician = await prisma.technician.findUnique({ where: { id }, include: { workingHours: true } });
    if (!technician || !seesReasons(viewer, technician.userId)) throw new NotFoundError("Technician");
    const [rules, taken, open] = await Promise.all([
      loadRules(prisma),
      prisma.timeOffRequest.findMany({
        where: {
          technicianId: id, status: "APPROVED", type: { in: ["LEAVE", "SICK"] },
          startsAt: { lt: fromNairobi(`${year + 1}-01-01`) }, endsAt: { gt: fromNairobi(`${year}-01-01`) },
        },
      }),
      prisma.businessHours.findMany({ where: { isActive: true }, select: { dayOfWeek: true } }),
    ]);
    const week = technician.workingHours.map((d) => ({ ...d, isWorking: d.isWorking && open.some((o) => o.dayOfWeek === d.dayOfWeek) }));
    const count = (type: TimeOffType) => countDaysOff(taken.filter((t) => t.type === type), year, week);
    const allowance = technician.leaveDays ?? rules.leaveDaysPerYear;
    const leaveTaken = count("LEAVE");
    return { year, allowance, taken: leaveTaken, left: allowance - leaveTaken, sickDays: count("SICK") };
  },
};
