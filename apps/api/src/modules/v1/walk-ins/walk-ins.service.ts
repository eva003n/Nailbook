import {
  BookingConflictError as CoreConflict, nairobiDayBounds, nextGap, shownStart, WalkInCannotStartError, WalkInNotWaitingError, WalkInOrderError,
  WalkInService, WalkInWhyMissingError, type WalkInChoice, type WalkInLeft,
} from "@nailbook/core";
import { prisma } from "../../../shared/lib/index.js";
import { publishEvent } from "../../../shared/lib/events.js";
import { BookingNotFoundError, ConflictError, UnprocessableError } from "../../../shared/types/errors.js";
import { firstName, seesAllClients, type Viewer } from "../bookings/bookings.access.js";
import type { Actor } from "../bookings/bookings.service.js";
import { translateBookingError } from "../bookings/bookings.errors.js";
import { customersService } from "../customers/customers.service.js";
import { notifications } from "../notifications/notifications.service.js";

const walkIns = new WalkInService(prisma);

export interface WalkInInput {
  serviceIds: string[];
  name?: string | undefined;
  phone?: string | undefined;
  /** They agreed to be saved as a client */
  save: boolean;
}

type StaffActor = Actor & { id: string };

/** What went wrong, in words staff can act on. */
function translate(error: unknown): never {
  if (error instanceof WalkInNotWaitingError) throw new ConflictError("NOT_WAITING", "They are no longer on the waiting list");
  if (error instanceof WalkInCannotStartError || error instanceof CoreConflict) {
    throw new ConflictError("CANNOT_START", "That time was just taken, or the visit no longer fits. Choose again");
  }
  if (error instanceof WalkInOrderError) {
    const who = error.personAhead ? firstName(error.personAhead) : "Someone ahead";
    throw new ConflictError("SOMEONE_AHEAD", `${who} came first and would wait longer`);
  }
  if (error instanceof WalkInWhyMissingError) throw new UnprocessableError("WHY_MISSING", "Say why someone else takes them");
  return translateBookingError(error);
}

const changed = () => publishEvent("walk-ins.changed", {});

/** Saves them as a client only if they agreed. Details already on file are never changed. */
async function details({ save, ...input }: WalkInInput) {
  if (!save) return input;
  if (!input.phone || !input.name) throw new UnprocessableError("DETAILS_MISSING", "Add a name and phone number to save them as a client");
  const { id } = await customersService.findOrCreate(input.phone, input.name);
  return { ...input, customerId: id };
}

async function announceStart(bookingId: string) {
  await publishEvent("booking.created", { bookingId });
  await changed();
  return { bookingId };
}

export const walkInsService = {
  /** Who is waiting, whose turn it is, and today's count. Never includes a phone number. */
  async today(viewer: Viewer) {
    const { start, end } = nairobiDayBounds();
    const [{ salon, rows, turns }, byStatus, texts] = await Promise.all([
      walkIns.queue(),
      prisma.walkIn.groupBy({ by: ["status"], where: { cameAt: { gte: start, lt: end } }, _count: true }),
      prisma.notification.findMany({
        where: { type: "WALK_IN_TURN", walkIn: { cameAt: { gte: start, lt: end } } }, select: { walkInId: true, status: true },
      }),
    ]);
    const count = (...statuses: string[]) => byStatus.filter((s) => statuses.includes(s.status)).reduce((sum, s) => sum + s._count, 0);
    const nameOf = (id: string) => salon.technicians.find((t) => t.id === id)?.name ?? "";
    return {
      counts: {
        came: count("WAITING", "CALLED", "STARTED", "LEFT"), served: count("STARTED"), waiting: count("WAITING", "CALLED"), left: count("LEFT"),
      },
      waiting: rows.map((row) => {
        const turn = turns.get(row.id) ?? null;
        const isNow = turn !== null && turn.start <= salon.now;
        const technician = salon.technicians.find((t) => t.id === turn?.technicianId);
        const gap = isNow && technician ? nextGap(technician, salon.now) : null;
        return {
          id: row.id,
          name: row.name && (seesAllClients(viewer) ? row.name : firstName(row.name)),
          cameAt: row.cameAt,
          calledAt: isNow ? (row.calledAt ?? new Date()) : null,
          services: row.services.map((s) => ({ id: s.service.id, name: s.service.name })),
          priceKes: row.services.reduce((sum, s) => sum + s.service.priceKes, 0),
          hasPhone: row.phone !== null,
          sms: texts.find((t) => t.walkInId === row.id)?.status ?? null,
          /** Null when there is no time left today */
          turn: turn && {
            technicianId: turn.technicianId,
            technicianName: nameOf(turn.technicianId),
            start: shownStart(turn.start, salon.now),
            isNow,
            freeUntil: gap && { at: new Date(gap.until), closes: gap.closes },
          },
        };
      }),
    };
  },

  async options(serviceIds: string[]) {
    const options = await walkIns.options(serviceIds).catch(translate);
    return {
      ...options,
      technicians: options.technicians.map((t) => ({ ...t, ahead: t.ahead && { name: t.ahead.name && firstName(t.ahead.name) } })),
    };
  },

  async wait(input: WalkInInput, choice: WalkInChoice, actor: StaffActor) {
    const id = await walkIns.wait(await details(input), choice, actor).catch(translate);
    await changed();
    return { id };
  },

  async didNotStay(serviceIds: string[], reason: WalkInLeft, actor: StaffActor) {
    const id = await walkIns.didNotStay({ serviceIds }, reason, actor).catch(translate);
    await changed();
    return { id };
  },

  async startNew(input: WalkInInput, choice: WalkInChoice, actor: StaffActor) {
    return announceStart(await walkIns.startNew(await details(input), choice, actor).catch(translate));
  },

  async start(id: string, choice: WalkInChoice, actor: StaffActor) {
    return announceStart(await walkIns.start(id, choice, actor).catch(translate));
  },

  async leave(id: string, reason: WalkInLeft) {
    await walkIns.leave(id, reason).catch(translate);
    await changed();
  },

  /** One SMS each, and only when it is their turn. */
  async textTurn(id: string) {
    await walkIns.syncTurns();
    const row = await prisma.walkIn.findUnique({ where: { id }, select: { status: true, phone: true } });
    if (!row || (row.status !== "WAITING" && row.status !== "CALLED")) return translate(new WalkInNotWaitingError());
    if (row.status !== "CALLED") throw new ConflictError("NOT_THEIR_TURN", "It isn't their turn yet");
    if (!row.phone) throw new UnprocessableError("NO_PHONE", "They didn't give a phone number");
    await notifications.notifyTurn(id);
    await changed();
  },

  /** What marking this booking as a no-show would free. */
  async ifFreed(bookingId: string) {
    const freed = await walkIns.ifFreed(bookingId);
    if (!freed) throw new BookingNotFoundError();
    return { ...freed, next: freed.next && { ...freed.next, name: freed.next.name && firstName(freed.next.name) } };
  },
};
