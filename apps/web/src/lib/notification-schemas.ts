import { z } from "zod";

export const NotificationStatusSchema = z.enum([
  "SCHEDULED",
  "PENDING",
  "QUEUED",
  "PROCESSING",
  "SENT",
  "DELIVERED",
  "READ",
  "FAILED",
  "DEAD_LETTER",
  "CANCELLED",
]);

export const NotificationRecipientSchema = z.enum([
  "OWNER",
  "STAFF",
  "CLIENT",
]);

export const NotificationSchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  recipientId: z.string(),
  recipientType: NotificationRecipientSchema,
  /** Plain text on purpose: a new kind of message must not empty the list. */
  type: z.string(),
  channel: z.string(),
  payload: z.object({ subject: z.string(), text: z.string() }).partial().nullable().catch(null),
  metadata: z.any().nullable().optional(),
  status: NotificationStatusSchema,
  scheduledAt: z.string().datetime().nullable().optional(),
  sentAt: z.string().datetime().nullable().optional(),
  deliveredAt: z.string().datetime().nullable().optional(),
  readAt: z.string().datetime().nullable().optional(),
  failedAt: z.string().datetime().nullable().optional(),
  lastError: z.string().nullable().optional(),
  correlationId: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
  booking: z.object({
    id: z.string().uuid(),
    reference: z.string(),
    appointmentAt: z.string().optional(),
    customer: z.object({ name: z.string(), phone: z.string() }).optional(),
  }).optional(),
});

export type Notification = z.infer<typeof NotificationSchema>;
export type NotificationStatus = z.infer<typeof NotificationStatusSchema>;

export const NotificationListSchema = z.object({
  data: z.array(NotificationSchema),
  meta: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
    hasNextPage: z.boolean(),
    hasPrevPage: z.boolean(),
  }).optional(),
});

export const UnreadCountSchema = z.object({
  count: z.number().int().nonnegative(),
});