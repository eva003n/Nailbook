import type { Request, Response, NextFunction } from "express";
import { isSessionEnded, SESSION_LIFETIME_MS } from "../lib/sessions.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { UnauthorizedError, ForbiddenError } from "../types/errors.js";

export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
}


export const authenticate = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.session.userId) {
    next(new UnauthorizedError());
    return;
  }

  const startedAt = req.session.authenticatedAt;
  const isTooOld = Boolean(startedAt) && Date.now() - startedAt! >= SESSION_LIFETIME_MS;
  // Their password changed, or the owner turned their login off.
  if (isTooOld || (await isSessionEnded(req.session.userId, startedAt))) {
    req.session.destroy((err) => {
      if (err) return next(err);
      next(new UnauthorizedError());
    });
    return;
  }

  req.user = {
    role: req.session.role as Request["user"]["role"],
    userId: req.session.userId as string,
  };
  next();
});

export const requireRole = (...roles: string[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      next(new ForbiddenError("Insufficient permissions"));
      return;
    }
    next();
  };
};
