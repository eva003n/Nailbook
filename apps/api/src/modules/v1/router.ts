import { Router } from "express";
import { healthRoutes } from "./health/health.routes.js";
import { webhooksRoutes } from "./webhooks/webhooks.routes.js";
import { authRoutes } from "./auth/auth.routes.js";
import { servicesRoutes } from "./services/services.routes.js";
import { customersRoutes } from "./customers/customers.routes.js";
import { slotsRoutes } from "./slots/slots.routes.js";
import { bookingsRoutes } from "./bookings/bookings.routes.js";
import { paymentsRoutes } from "./payments/payments.routes.js";
import { dashboardRoutes } from "./dashboard/dashboard.routes.js";
import { notificationsRoutes } from "./notifications/notifications.routes.js";
import { pushSubscriptionsRoutes } from "./push-subscriptions/push-subscriptions.routes.js";
import { businessHoursRoutes } from "./business-hours/business-hours.routes.js";
import { eventsRoutes } from "./events/events.routes.js";
import { techniciansRoutes } from "./technicians/technicians.routes.js";
import { teamRoutes } from "./team/team.routes.js";
import { calendarRoutes } from "./calendar/calendar.routes.js";
import { settingsRoutes } from "./settings/settings.routes.js";
import { walkInsRoutes } from "./walk-ins/walk-ins.routes.js";
import { publicRoutes } from "./public/public.routes.js";

const router: ReturnType<typeof Router> = Router();

// Health check endpoint (public, no auth)
router.use("/health", healthRoutes);

// Webhook endpoints (public, no login, results are confirmed with the provider)
router.use("/webhooks", webhooksRoutes);

// Customer website endpoints (public, rate-limited, reference + phone checks)
router.use("/public", publicRoutes);

// API routes (authenticated)
router.use("/auth", authRoutes);
router.use("/services", servicesRoutes);
router.use("/customers", customersRoutes);
router.use("/slots", slotsRoutes);
router.use("/bookings", bookingsRoutes);
router.use("/walk-ins", walkInsRoutes);
router.use("/technicians", techniciansRoutes);
router.use("/team", teamRoutes);
router.use("/calendar", calendarRoutes);
router.use("/payments", paymentsRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/notifications", notificationsRoutes);
router.use("/push-subscriptions", pushSubscriptionsRoutes);
router.use("/business-hours", businessHoursRoutes);
router.use("/settings", settingsRoutes);
router.use("/events", eventsRoutes);

export { router as v1Routes };
