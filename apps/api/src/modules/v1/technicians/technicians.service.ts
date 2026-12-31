import { addDays, fromNairobi, isOverlapError, nairobiDate, nairobiWeekday, type DatabaseTransaction } from "@nailbook/core";
import { clientOf, WALK_IN_CONTACT } from "../bookings/bookings.client.js";
import { prisma } from "../../../shared/lib/index.js";
import { publishEvent } from "../../../shared/lib/events.js";
import { ConflictError, NotFoundError, UnprocessableError } from "../../../shared/types/errors.js";
import type { Viewer } from "../bookings/bookings.access.js";
import { weeksWithoutRest } from "./leave.js";

export interface DayHours {
  startTime: string;
  endTime: string;
  breakStart?: string | null | undefined;
  breakEnd?: string | null | undefined;
  isWorking: boolean;
}

export interface WorkingDay extends DayHours {
  dayOfWeek: number;
}

export interface TechnicianInput {
  name?: string | undefined;
  userId?: string | null | undefined;
  isActive?: boolean | undefined;
  sortOrder?: number | undefined;
  /** Null goes back to the salon's usual number */
  leaveDays?: number | null | undefined;
  serviceIds?: string[] | undefined;
  workingHours?: WorkingDay[] | undefined;
}

export interface AffectedBooking {
  id: string;
  reference: string;
  appointmentAt: string;
  customerName: string;
  reason: string;
}

/** Skills, week and upcoming time off. A function, because "upcoming" changes. */
const details = () => ({
  skills: { select: { serviceId: true } },
  workingHours: { orderBy: { dayOfWeek: "asc" as const } },
  calendarEntries: {
    where: { isActive: true, kind: "TIME_OFF" as const, endsAt: { gte: new Date() } },
    orderBy: { startsAt: "asc" as const },
    include: { timeOff: { select: { type: true } } },
  },
  dayChanges: { where: { date: { gte: addDays(nairobiDate(), -6) } }, orderBy: { date: "asc" as const } },
});

/** How many weeks ahead we look for a missing rest day. */
const REST_WEEKS = 5;

/** Why someone is off is between them and the owner. Everyone else only sees that they are off. */
export const seesReasons = (viewer: Viewer, technicianUserId: string | null): boolean =>
  viewer.role === "OWNER" || viewer.userId === technicianUserId;

const find = (id: string) => prisma.technician.findUnique({ where: { id }, include: details() });

type Row = NonNullable<Awaited<ReturnType<typeof find>>>;

function view(t: Row, viewer: Viewer, openDays: number[]) {
  const isPrivate = !seesReasons(viewer, t.userId);
  const today = nairobiDate();
  return {
    id: t.id,
    name: t.name,
    userId: t.userId,
    isActive: t.isActive,
    sortOrder: t.sortOrder,
    serviceIds: t.skills.map((s) => s.serviceId),
    workingHours: t.workingHours.map(({ dayOfWeek, startTime, endTime, breakStart, breakEnd, isWorking }) => ({
      dayOfWeek, startTime, endTime, breakStart, breakEnd, isWorking,
    })),
    timeOff: t.calendarEntries.map((e) => ({
      id: e.id, startsAt: e.startsAt.toISOString(), endsAt: e.endsAt.toISOString(),
      note: isPrivate ? null : e.note, type: isPrivate ? null : (e.timeOff?.type ?? null),
    })),
    dayChanges: t.dayChanges.filter((c) => c.date >= today).map(({ date, startTime, endTime, breakStart, breakEnd, isWorking }) => ({
      date, startTime, endTime, breakStart, breakEnd, isWorking,
    })),
    ...(viewer.role === "OWNER"
      ? {
          leaveDays: t.leaveDays,
          weeksWithoutRest: weeksWithoutRest({
            from: today, weeks: REST_WEEKS, changes: t.dayChanges, timeOff: t.calendarEntries,
            week: t.workingHours.map((d) => ({ ...d, isWorking: d.isWorking && openDays.includes(d.dayOfWeek) })),
          }),
        }
      : {}),
  };
}

const loadOpenDays = async () =>
  (await prisma.businessHours.findMany({ where: { isActive: true }, select: { dayOfWeek: true } })).map((d) => d.dayOfWeek);

type Change = TechnicianInput & {
  /** One date only. No hours means they don't work then */
  day?: { date: string; hours: DayHours | undefined };
};

/** Upcoming bookings that wouldn't fit the technician any more after a change. */
export async function affectedBookings(technicianId: string, change: Change): Promise<AffectedBooking[]> {
  // A date with its own hours doesn't follow the normal week.
  const changedDates = new Set(
    (await prisma.technicianDayChange.findMany({ where: { technicianId }, select: { date: true } })).map((c) => c.date),
  );
  const entries = await prisma.calendarEntry.findMany({
    where: { technicianId, kind: "BOOKING", isActive: true, startsAt: { gte: new Date() } },
    include: { booking: { include: { customer: true, walkIn: WALK_IN_CONTACT, services: true } } },
    orderBy: { startsAt: "asc" },
  });
  return entries.flatMap((entry) => {
    const { booking } = entry;
    if (!booking || !["PENDING", "APPROVED", "RESCHEDULED"].includes(booking.status)) return [];
    const reason = whyNot(entry, booking.services.map((s) => s.serviceId), change, changedDates);
    return reason
      ? [{
          id: booking.id, reference: booking.reference, appointmentAt: booking.appointmentAt.toISOString(),
          customerName: clientOf(booking).name, reason,
        }]
      : [];
  });
}

function whyNot(entry: { startsAt: Date; endsAt: Date; busyUntil: Date }, serviceIds: string[], change: Change, changedDates: Set<string>): string | null {
  if (change.isActive === false) return "They will no longer take bookings";
  if (change.serviceIds && serviceIds.some((id) => !change.serviceIds!.includes(id))) return "They will no longer do this service";
  const date = nairobiDate(entry.startsAt);
  if (change.day ? change.day.date !== date : !change.workingHours || changedDates.has(date)) return null;

  const day = change.day ? change.day.hours : change.workingHours?.find((d) => d.dayOfWeek === nairobiWeekday(entry.startsAt));
  if (!day?.isWorking) return "They will no longer work that day";
  if (entry.startsAt < fromNairobi(date, day.startTime) || entry.endsAt > fromNairobi(date, day.endTime)) return "Outside the new working hours";
  if (day.breakStart && day.breakEnd && entry.startsAt < fromNairobi(date, day.breakEnd) && entry.busyUntil > fromNairobi(date, day.breakStart)) {
    return "During the new break";
  }
  return null;
}

/** Stops with the list of affected bookings unless the owner has already seen it. */
export async function warnFirst(affected: AffectedBooking[], confirmed: boolean) {
  if (affected.length > 0 && !confirmed) {
    throw new ConflictError(
      "BOOKINGS_AFFECTED",
      `${affected.length} upcoming ${affected.length === 1 ? "booking is" : "bookings are"} affected by this change`,
      { bookings: affected },
    );
  }
}

async function assertLinks(input: TechnicianInput, technicianId?: string) {
  if (input.userId) {
    const user = await prisma.user.findUnique({ where: { id: input.userId }, include: { technician: true } });
    if (!user || user.deletedAt) throw new NotFoundError("User");
    if (user.technician && user.technician.id !== technicianId) {
      throw new ConflictError("LOGIN_IN_USE", `This login already belongs to ${user.technician.name}`);
    }
  }
  if (input.serviceIds?.length) {
    const found = await prisma.nailService.count({ where: { id: { in: input.serviceIds }, deletedAt: null } });
    if (found !== new Set(input.serviceIds).size) throw new NotFoundError("Service");
  }
}

const hoursData = (hours: WorkingDay[]) =>
  hours.map((d) => ({ ...d, breakStart: d.breakStart ?? null, breakEnd: d.breakEnd ?? null }));

/**
 * Time off goes in the same calendar as bookings, so the database refuses it over a booking.
 * @param save runs in the same transaction, with the id of the new calendar entry
 */
export async function blockCalendar(
  technicianId: string,
  { startsAt, endsAt, note }: { startsAt: Date; endsAt: Date; note?: string | null | undefined },
  save: (tx: DatabaseTransaction, calendarEntryId: string) => Promise<unknown>,
) {
  try {
    await prisma.$transaction(async (tx) => {
      const entry = await tx.calendarEntry.create({
        data: { technicianId, kind: "TIME_OFF", startsAt, endsAt, busyUntil: endsAt, note: note ?? null },
      });
      await save(tx, entry.id);
    });
  } catch (error) {
    if (!isOverlapError(error)) throw error;
    const clashes = await prisma.calendarEntry.findMany({
      where: { technicianId, isActive: true, startsAt: { lt: endsAt }, busyUntil: { gt: startsAt } },
      include: { booking: { include: { customer: true, walkIn: WALK_IN_CONTACT } } },
      orderBy: { startsAt: "asc" },
    });
    throw new ConflictError("TIME_OFF_CLASHES", "Reschedule or cancel the bookings in this period first", {
      bookings: clashes.flatMap(({ booking }) => booking
        ? [{
            id: booking.id, reference: booking.reference, appointmentAt: booking.appointmentAt.toISOString(),
            customerName: clientOf(booking).name, reason: "Booked during this time off",
          }]
        : []),
    });
  }
}

export const techniciansService = {
  async list(includeInactive: boolean, viewer: Viewer) {
    const [openDays, rows] = await Promise.all([loadOpenDays(), prisma.technician.findMany({
      where: includeInactive ? {} : { isActive: true },
      include: details(),
      orderBy: { sortOrder: "asc" },
    })]);
    return rows.map((row) => view(row, viewer, openDays));
  },

  async getById(id: string, viewer: Viewer) {
    const [openDays, row] = await Promise.all([loadOpenDays(), find(id)]);
    if (!row) throw new NotFoundError("Technician");
    return view(row, viewer, openDays);
  },

  async create(input: TechnicianInput & { name: string }, viewer: Viewer) {
    await assertLinks(input);
    const last = await prisma.technician.aggregate({ _max: { sortOrder: true } });
    const salonHours = input.workingHours ?? (await prisma.businessHours.findMany()).map((h) => ({
      dayOfWeek: h.dayOfWeek, startTime: h.openTime, endTime: h.closeTime, isWorking: h.isActive,
    }));
    const { id } = await prisma.technician.create({
      data: {
        name: input.name,
        userId: input.userId ?? null,
        leaveDays: input.leaveDays ?? null,
        sortOrder: input.sortOrder ?? (last._max.sortOrder ?? -1) + 1,
        skills: { create: [...new Set(input.serviceIds ?? [])].map((serviceId) => ({ serviceId })) },
        workingHours: { create: hoursData(salonHours) },
      },
    });
    await publishEvent("technicians.changed", { technicianId: id });
    return this.getById(id, viewer);
  },

  async update(id: string, input: TechnicianInput, confirmed: boolean, viewer: Viewer) {
    await this.getById(id, viewer);
    await assertLinks(input, id);
    await warnFirst(await affectedBookings(id, input), confirmed);

    const { serviceIds, workingHours, name, userId, isActive, sortOrder, leaveDays } = input;
    await prisma.$transaction(async (tx) => {
      // The same lock a booking takes, so hours can't change halfway through one.
      await tx.$queryRaw`SELECT "id" FROM "technicians" WHERE "id" = ${id} FOR UPDATE`;
      await tx.technician.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(userId !== undefined ? { userId } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          ...(sortOrder !== undefined ? { sortOrder } : {}),
          ...(leaveDays !== undefined ? { leaveDays } : {}),
        },
      });
      if (serviceIds) {
        await tx.technicianSkill.deleteMany({ where: { technicianId: id } });
        await tx.technicianSkill.createMany({ data: [...new Set(serviceIds)].map((serviceId) => ({ technicianId: id, serviceId })) });
      }
      if (workingHours) {
        await tx.technicianWorkingHours.deleteMany({ where: { technicianId: id } });
        await tx.technicianWorkingHours.createMany({ data: hoursData(workingHours).map((d) => ({ ...d, technicianId: id })) });
      }
    });
    await publishEvent("technicians.changed", { technicianId: id });
    return this.getById(id, viewer);
  },

  /** Time off the owner adds needs no request, so it is approved at once. */
  async addTimeOff(
    id: string,
    input: { startsAt: string; endsAt: string; note?: string | undefined; type?: "LEAVE" | "SICK" | "OTHER" | undefined },
    viewer: Viewer,
  ) {
    await this.getById(id, viewer);
    const period = { startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt), note: input.note ?? null };
    if (period.endsAt <= period.startsAt) throw new UnprocessableError("INVALID_TIME_OFF", "The end must be after the start");
    await blockCalendar(id, period, async (tx, calendarEntryId) => {
      await tx.timeOffRequest.create({
        data: {
          ...period, technicianId: id, type: input.type ?? "OTHER", status: "APPROVED", calendarEntryId,
          answeredById: viewer.userId, answeredAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: { entityType: "Technician", entityId: id, action: "time_off.added", actorType: "OWNER", actorId: viewer.userId, after: { calendarEntryId } },
      });
    });
    await publishEvent("technicians.changed", { technicianId: id });
    return this.getById(id, viewer);
  },

  async removeTimeOff(id: string, entryId: string, viewer: Viewer) {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.calendarEntry.updateMany({
        where: { id: entryId, technicianId: id, kind: "TIME_OFF", isActive: true },
        data: { isActive: false },
      });
      if (count === 0) throw new NotFoundError("Time off");
      await tx.timeOffRequest.updateMany({ where: { calendarEntryId: entryId }, data: { status: "WITHDRAWN" } });
      await tx.auditLog.create({
        data: { entityType: "Technician", entityId: id, action: "time_off.removed", actorType: "OWNER", actorId: viewer.userId, after: { calendarEntryId: entryId } },
      });
    });
    await publishEvent("technicians.changed", { technicianId: id });
    return this.getById(id, viewer);
  },
};
