import type { Request, Response } from "express";
import { z } from "zod";
import { created, success } from "../../../shared/utils/response.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";
import { nairobiDate } from "@nailbook/core";
import { calendarChangesService } from "./calendar-changes.service.js";
import { techniciansService } from "./technicians.service.js";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:mm");

const workingDaySchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: time,
    endTime: time,
    breakStart: time.nullish(),
    breakEnd: time.nullish(),
    isWorking: z.boolean(),
  })
  .refine((d) => d.endTime > d.startTime, { message: "The day must end after it starts", path: ["endTime"] })
  .refine((d) => !d.breakStart === !d.breakEnd, { message: "Give both the start and end of the break", path: ["breakEnd"] })
  .refine((d) => !d.breakStart || !d.breakEnd || (d.breakEnd > d.breakStart && d.breakStart >= d.startTime && d.breakEnd <= d.endTime), {
    message: "The break must be inside working hours", path: ["breakEnd"],
  });

const workingHoursSchema = z
  .array(workingDaySchema)
  .length(7, "Give all seven days")
  .refine((days) => new Set(days.map((d) => d.dayOfWeek)).size === 7, "Each day must appear once");

const fields = {
  name: z.string().trim().min(2).max(60),
  userId: z.uuid().nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
  leaveDays: z.number().int().min(0).max(366).nullable().optional(),
  serviceIds: z.array(z.uuid()).max(200).optional(),
  workingHours: workingHoursSchema.optional(),
};

export const createTechnicianSchema = z.object(fields);
export const updateTechnicianSchema = z.object({
  ...fields,
  name: fields.name.optional(),
  /** True once the owner has seen which bookings are affected */
  confirm: z.boolean().optional(),
});
const timeOffType = z.enum(["LEAVE", "SICK", "OTHER"]);
export const timeOffSchema = z.object({
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  note: z.string().trim().max(200).optional(),
  type: timeOffType.optional(),
});
export const askTimeOffSchema = timeOffSchema.extend({ type: timeOffType });
export const refuseSchema = z.object({ reason: z.string().trim().min(2).max(200) });
export const requestsQuerySchema = z.object({ status: z.enum(["WAITING", "APPROVED", "REFUSED", "WITHDRAWN"]).optional() });
export const dayParamSchema = z.object({ id: z.uuid(), date: z.iso.date() });
export const confirmQuerySchema = z.object({ confirm: z.enum(["true", "false"]).optional() });
export const dateQuerySchema = z.object({ date: z.iso.date().optional() });
export const yearQuerySchema = z.object({ year: z.coerce.number().int().min(2020).max(2100).optional() });

export const dayChangeSchema = z
  .object({
    isWorking: z.boolean(),
    startTime: time.optional(),
    endTime: time.optional(),
    breakStart: time.nullish(),
    breakEnd: time.nullish(),
    confirm: z.boolean().optional(),
  })
  .refine((d) => !d.isWorking || (d.startTime && d.endTime && d.endTime > d.startTime), {
    message: "Give the start and end of the day", path: ["endTime"],
  })
  .refine((d) => !d.breakStart === !d.breakEnd, { message: "Give both the start and end of the break", path: ["breakEnd"] })
  .refine((d) => !d.breakStart || !d.breakEnd || !d.startTime || !d.endTime
    || (d.breakEnd > d.breakStart && d.breakStart >= d.startTime && d.breakEnd <= d.endTime), {
    message: "The break must be inside working hours", path: ["breakEnd"],
  });
export const idParamSchema = z.object({ id: z.uuid() });
export const timeOffParamSchema = z.object({ id: z.uuid(), entryId: z.uuid() });
export const listQuerySchema = z.object({ includeInactive: z.enum(["true", "false"]).optional() });

const idOf = (req: Request) => (req.validated!.params as z.infer<typeof idParamSchema>).id;

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { includeInactive } = req.validated!.query as z.infer<typeof listQuerySchema>;
  success(res, await techniciansService.list(includeInactive === "true", req.user));
});

export const getOne = asyncHandler(async (req: Request, res: Response) => {
  success(res, await techniciansService.getById(idOf(req), req.user));
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  created(res, await techniciansService.create(req.validated!.body as z.infer<typeof createTechnicianSchema>, req.user));
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const { confirm, ...input } = req.validated!.body as z.infer<typeof updateTechnicianSchema>;
  success(res, await techniciansService.update(idOf(req), input, confirm ?? false, req.user));
});

export const addTimeOff = asyncHandler(async (req: Request, res: Response) => {
  created(res, await techniciansService.addTimeOff(idOf(req), req.validated!.body as z.infer<typeof timeOffSchema>, req.user));
});

export const removeTimeOff = asyncHandler(async (req: Request, res: Response) => {
  const { id, entryId } = req.validated!.params as z.infer<typeof timeOffParamSchema>;
  success(res, await techniciansService.removeTimeOff(id, entryId, req.user));
});

// ─── One date ────────────────────────────────────────────────

const dayOf = (req: Request) => req.validated!.params as z.infer<typeof dayParamSchema>;

export const setDay = asyncHandler(async (req: Request, res: Response) => {
  const { id, date } = dayOf(req);
  const { confirm, ...input } = req.validated!.body as z.infer<typeof dayChangeSchema>;
  success(res, await calendarChangesService.setDay(id, date, input, confirm ?? false, req.user));
});

export const clearDay = asyncHandler(async (req: Request, res: Response) => {
  const { id, date } = dayOf(req);
  const { confirm } = req.validated!.query as z.infer<typeof confirmQuerySchema>;
  success(res, await calendarChangesService.clearDay(id, date, confirm === "true", req.user));
});

export const markSick = asyncHandler(async (req: Request, res: Response) => {
  const { id, date } = dayOf(req);
  success(res, await calendarChangesService.markSick(id, date, req.user));
});

export const getCover = asyncHandler(async (req: Request, res: Response) => {
  const { date } = req.validated!.query as z.infer<typeof dateQuerySchema>;
  success(res, await calendarChangesService.cover(idOf(req), date ?? nairobiDate()));
});

export const getLeave = asyncHandler(async (req: Request, res: Response) => {
  const { year } = req.validated!.query as z.infer<typeof yearQuerySchema>;
  success(res, await calendarChangesService.leave(idOf(req), year ?? Number(nairobiDate().slice(0, 4)), req.user));
});

// ─── Asking for time off ─────────────────────────────────────

export const listRequests = asyncHandler(async (req: Request, res: Response) => {
  const { status } = req.validated!.query as z.infer<typeof requestsQuerySchema>;
  success(res, await calendarChangesService.listRequests(req.user, status));
});

export const askTimeOff = asyncHandler(async (req: Request, res: Response) => {
  created(res, await calendarChangesService.ask(req.validated!.body as z.infer<typeof askTimeOffSchema>, req.user));
});

export const withdrawRequest = asyncHandler(async (req: Request, res: Response) => {
  success(res, await calendarChangesService.withdraw(idOf(req), req.user));
});

export const approveRequest = asyncHandler(async (req: Request, res: Response) => {
  success(res, await calendarChangesService.approve(idOf(req), req.user));
});

export const refuseRequest = asyncHandler(async (req: Request, res: Response) => {
  const { reason } = req.validated!.body as z.infer<typeof refuseSchema>;
  success(res, await calendarChangesService.refuse(idOf(req), reason, req.user));
});
