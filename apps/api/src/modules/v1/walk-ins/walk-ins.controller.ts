import type { Request, Response } from "express";
import { z } from "zod";
import { created, noContent, success } from "../../../shared/utils/response.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";
import { walkInsService } from "./walk-ins.service.js";

// --- Validation schemas (exported for use in routes) ---

const serviceIds = z.array(z.uuid()).min(1).max(10);
const reason = z.enum(["TOO_LONG", "NO_ANSWER", "OTHER"]);
const choice = {
  /** Leave out for the app's suggestion */
  technicianId: z.uuid().optional(),
  /** Needed when it isn't the app's suggestion */
  why: z.enum(["ASKED_FOR", "COULD_NOT", "OTHER"]).optional(),
};

export const walkInParamSchema = z.object({ id: z.uuid() });
export const optionsSchema = z.object({ serviceIds });
export const addSchema = z.object({
  serviceIds,
  name: z.string().trim().min(1).max(100).optional(),
  phone: z.string().regex(/^254[17]\d{8}$/, "Invalid Kenyan phone number").optional(),
  /** They agreed to be saved as a client */
  save: z.boolean().default(false),
  ...choice,
});
export const startSchema = z.object(choice);
export const leaveSchema = z.object({ reason });
export const didNotStaySchema = z.object({ serviceIds, reason });
export const smsSchema = z.object({}).optional();

// --- Handlers ---

const idOf = (req: Request) => (req.validated!.params as z.infer<typeof walkInParamSchema>).id;
const actorOf = (req: Request) => ({ type: req.user.role === "OWNER" ? "OWNER" as const : "STAFF" as const, id: req.user.userId });
const addInput = (req: Request) => {
  const { technicianId, why, ...input } = req.validated!.body as z.infer<typeof addSchema>;
  return { input, choice: { technicianId, why } };
};

export const listWalkIns = asyncHandler(async (req: Request, res: Response) => {
  success(res, await walkInsService.today(req.user));
});

export const getOptions = asyncHandler(async (req: Request, res: Response) => {
  success(res, await walkInsService.options((req.validated!.body as z.infer<typeof optionsSchema>).serviceIds));
});

export const addToList = asyncHandler(async (req: Request, res: Response) => {
  const { input, choice } = addInput(req);
  created(res, await walkInsService.wait(input, choice, actorOf(req)));
});

export const startNow = asyncHandler(async (req: Request, res: Response) => {
  const { input, choice } = addInput(req);
  created(res, await walkInsService.startNew(input, choice, actorOf(req)));
});

export const didNotStay = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validated!.body as z.infer<typeof didNotStaySchema>;
  created(res, await walkInsService.didNotStay(body.serviceIds, body.reason, actorOf(req)));
});

export const startWaiting = asyncHandler(async (req: Request, res: Response) => {
  success(res, await walkInsService.start(idOf(req), req.validated!.body as z.infer<typeof startSchema>, actorOf(req)));
});

export const markLeft = asyncHandler(async (req: Request, res: Response) => {
  await walkInsService.leave(idOf(req), (req.validated!.body as z.infer<typeof leaveSchema>).reason);
  noContent(res);
});

export const sendTurnSms = asyncHandler(async (req: Request, res: Response) => {
  await walkInsService.textTurn(idOf(req));
  noContent(res);
});

export const getIfFreed = asyncHandler(async (req: Request, res: Response) => {
  success(res, await walkInsService.ifFreed(idOf(req)));
});
