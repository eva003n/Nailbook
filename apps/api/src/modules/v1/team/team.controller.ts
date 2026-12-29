import type { Request, Response } from "express";
import { z } from "zod";
import { created, success } from "../../../shared/utils/response.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";
import { teamService } from "./team.service.js";

const email = z.string().trim().toLowerCase().email().max(255);

export const idParamSchema = z.object({ id: z.string().uuid() });

/** No OWNER here, so this can never create another owner. A technician's login needs the technician it is for. */
export const createMemberSchema = z.discriminatedUnion("role", [
  z.object({ role: z.literal("STAFF"), name: z.string().trim().min(2).max(60), email, technicianId: z.string().uuid() }),
  z.object({ role: z.literal("RECEPTIONIST"), name: z.string().trim().min(2).max(60), email }),
]);

export const updateMemberSchema = z
  .object({ email: email.optional(), isActive: z.boolean().optional() })
  .refine((v) => v.email !== undefined || v.isActive !== undefined, "Nothing to change");

const idOf = (req: Request) => (req.validated!.params as z.infer<typeof idParamSchema>).id;

/** The answer holds a working link, so nothing on the way may keep a copy. */
const noStore = (res: Response) => res.set("Cache-Control", "no-store");

export const list = asyncHandler(async (_req: Request, res: Response) => {
  success(res, await teamService.list());
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  created(res, await teamService.create(req.validated!.body as z.infer<typeof createMemberSchema>, req.user.userId));
});

export const createLink = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  created(res, await teamService.createLink(idOf(req), req.user.userId));
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  success(res, await teamService.update(idOf(req), req.validated!.body as z.infer<typeof updateMemberSchema>, req.user.userId));
});
