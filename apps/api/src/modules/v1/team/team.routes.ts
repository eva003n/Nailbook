import { Router } from "express";
import { authenticate, requireRole } from "../../../shared/middleware/auth.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as c from "./team.controller.js";

const router: ReturnType<typeof Router> = Router();

// Logins are the owner's business only
router.use(authenticate, requireRole("OWNER"));

router.get("/", c.list);
router.post("/", validate(c.createMemberSchema), c.create);
// A new one-time link: for a first password, or a forgotten one
router.post("/:id/link", validate({ params: c.idParamSchema }), c.createLink);
router.patch("/:id", validate({ params: c.idParamSchema, body: c.updateMemberSchema }), c.update);

export { router as teamRoutes };
