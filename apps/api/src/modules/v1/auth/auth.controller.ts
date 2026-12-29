import type { Request, Response, NextFunction } from "express";
import { authService } from "./auth.service.js";
import { UnauthorizedError, AccountLockedError } from "../../../shared/types/errors.js";
import { success, noContent } from "../../../shared/utils/response.js";
import { _config } from "../../../shared/lib/config.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";
import { z } from "zod";

// Shared (btw frontend and backend)
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(8).max(72),
});

export type LoginAuth = z.infer<typeof loginSchema>;


export const login = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const input = req.validated!.body as LoginAuth;
  // Counts from before the password check, so a login turned off meanwhile doesn't get in.
  const startedAt = Date.now();

  try {
    const result = await authService.login(input);

    req.session.regenerate((err) => {
      if (err) return next(err);

      req.session.userId = result.user.id;
      req.session.role = result.user.role;
      req.session.authenticatedAt = startedAt;


      req.session.save((err) => {
        if (err) return next(err);

        success(res, {
          user: result.user,
        });
      });
    });
  } catch (error) {
    // Expose lockout info so the client can show a countdown
    if (error instanceof AccountLockedError) {
      return next(error);
    }
    next(error);
  }
});



export const logout = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  req.session.destroy((err) => {

    if (err) return next(err);
    res.clearCookie("sid");
    noContent(res);
  });
});

const newPassword = z.string().min(12, "Use at least 12 characters").max(72);

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(72),
  newPassword,
});

export const loginLinkSchema = z.object({ token: z.string().min(20).max(100) });
export const setPasswordSchema = loginLinkSchema.extend({ password: newPassword });

export const checkLoginLink = asyncHandler(async (req: Request, res: Response) => {
  const { token } = req.validated!.body as z.infer<typeof loginLinkSchema>;
  success(res, await authService.checkLoginLink(token));
});

export const setPassword = asyncHandler(async (req: Request, res: Response) => {
  const { token, password } = req.validated!.body as z.infer<typeof setPasswordSchema>;
  await authService.setPassword(token, password);
  noContent(res);
});

export const changePassword = asyncHandler(
  async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.userId;
    const { currentPassword, newPassword } = req.validated!.body as z.infer<
      typeof changePasswordSchema
    >;
    // Every other device is logged out; this one carries on.
    req.session.authenticatedAt = await authService.changePassword(userId, currentPassword, newPassword);
    noContent(res);
  },
);

export const me = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const user = await authService.me({ id: req.user.userId });

  if (!user) {
    return next(new UnauthorizedError("User not found"));
  }

  success(res, user, undefined, { type: "private", revalidation: "must-revalidate" });
});
