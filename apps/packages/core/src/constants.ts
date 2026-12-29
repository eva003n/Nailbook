/**
 * Queue name constants — single source of truth for all BullMQ queue names.
 *
 * Used by:
 *  - API (producers that enqueue jobs via BullMQ Queue instances)
 *  - Workers (consumers that process jobs via BullMQ Worker instances)
 */

export const Queue_Names = {
  NOTIFICATIONS: "notifications",
  PAYMENTS: "payments",
} as const;

export const JOB_NAMES = {
  SMS: "send-sms",
  EMAIL: "send-email",

  // Payments
  STK_PUSH: "stk-push",
  STK_CALLBACK: "stk-callback",
  STK_TIMEOUT_CHECK: "payment-timeout-check",
  STK_RECONCILIATION: "payment_reconciliation",
  // Notifications
  PUSH_NOTIFICATION: "send-push",
  // Bookings
  BOOKING_CHECKS: "booking-checks",
} as const;

