import { Router } from "express";
import { authenticate, requireRole } from "../../../shared/middleware/auth.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as c from "./technicians.controller.js";

const router: ReturnType<typeof Router> = Router();
const owner = requireRole("OWNER");
const frontDesk = requireRole("OWNER", "RECEPTIONIST");

router.use(authenticate);

// GET /api/v1/technicians?includeInactive=true
router.get("/", validate({ query: c.listQuerySchema }), c.list);

// Asking for time off: the owner sees every request, a technician their own
router.get("/time-off-requests", validate({ query: c.requestsQuerySchema }), c.listRequests);
router.post("/time-off-requests", requireRole("STAFF"), validate(c.askTimeOffSchema), c.askTimeOff);
router.post("/time-off-requests/:id/withdraw", requireRole("STAFF"), validate({ params: c.idParamSchema }), c.withdrawRequest);
router.post("/time-off-requests/:id/approve", owner, validate({ params: c.idParamSchema }), c.approveRequest);
router.post("/time-off-requests/:id/refuse", owner, validate({ params: c.idParamSchema, body: c.refuseSchema }), c.refuseRequest);

router.get("/:id", validate({ params: c.idParamSchema }), c.getOne);

// Changes are owner only
router.post("/", owner, validate(c.createTechnicianSchema), c.create);
router.patch("/:id", owner, validate({ params: c.idParamSchema, body: c.updateTechnicianSchema }), c.update);
router.post("/:id/time-off", owner, validate({ params: c.idParamSchema, body: c.timeOffSchema }), c.addTimeOff);
router.delete("/:id/time-off/:entryId", owner, validate({ params: c.timeOffParamSchema }), c.removeTimeOff);

// One date that differs from the normal week
router.put("/:id/days/:date", owner, validate({ params: c.dayParamSchema, body: c.dayChangeSchema }), c.setDay);
router.delete("/:id/days/:date", owner, validate({ params: c.dayParamSchema, query: c.confirmQuerySchema }), c.clearDay);

// Off at short notice: stop new bookings, then see who can take each existing one
router.post("/:id/days/:date/sick", frontDesk, validate({ params: c.dayParamSchema }), c.markSick);
router.get("/:id/cover", frontDesk, validate({ params: c.idParamSchema, query: c.dateQuerySchema }), c.getCover);

// Leave days left: the owner, and the technician for themselves
router.get("/:id/leave", validate({ params: c.idParamSchema, query: c.yearQuerySchema }), c.getLeave);

export { router as techniciansRoutes };
