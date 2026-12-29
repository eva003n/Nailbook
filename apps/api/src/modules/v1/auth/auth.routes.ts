import { Router } from "express";
import { authenticate } from "../../../shared/middleware/auth.middleware.js";
import { loginLinkRateLimit, loginRateLimit } from "../../../shared/middleware/rateLimit.middleware.js";
import * as authController from "./auth.controller.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";

const router: ReturnType<typeof Router> = Router();

// POST /auth/login
router
  .route("/login")
  .post(loginRateLimit, validate(authController.loginSchema), authController.login);

// One-time links, for a first or forgotten password. The token travels in the body, never in the address.
router.post("/login-link", loginLinkRateLimit, validate(authController.loginLinkSchema), authController.checkLoginLink);
router.post("/set-password", loginLinkRateLimit, validate(authController.setPasswordSchema), authController.setPassword);

// POST /auth/logout
router.route("/logout").delete(authenticate, authController.logout);

// POST /auth/change-password
router
  .route("/change-password")
  .post(authenticate, validate(authController.changePasswordSchema), authController.changePassword);

// GET /auth/me
router.route("/me").get(authenticate, authController.me);

export { router as authRoutes };
