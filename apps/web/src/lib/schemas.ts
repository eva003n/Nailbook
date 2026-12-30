import { z } from "zod";

// ---------- Enums ----------

export const BookingStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "CANCELLED",
  "COMPLETED",
  "NO_SHOW",
  "RESCHEDULED",
]);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

export const PaymentStatusSchema = z.enum([
  "PENDING",
  "SUCCESS",
  "FAILED",
  "CANCELLED",
  "EXPIRED",
  "REFUNDED",
  "RECONCILING",
  "IN_REVIEW",
]);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export const UserRoleSchema = z.enum(["OWNER", "STAFF", "RECEPTIONIST"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

/** Must match the database list exactly. */
export const ServiceCategorySchema = z.enum([
  "MANICURE",
  "PEDICURE",
  "ENHANCEMENTS",
  "NAIL_ART",
  "EXTENSIONS",
  "REMOVAL",
  "REPAIR",
  "TREATMENT",
]);
export type ServiceCategory = z.infer<typeof ServiceCategorySchema>;

// ─── Nested / shared shapes ─────────────────────────────────────────────────

/** On a colleague's booking, technicians get only the first name. */
export const CustomerRefSchema = z.object({
  id: z.string().uuid().nullable(),
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable().optional(),
});

export type CustomerRef = z.infer<typeof CustomerRefSchema>;

export const ServiceRefSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
});

export type ServiceRef = z.infer<typeof ServiceRefSchema>;

export const PaymentKindSchema = z.enum(["DEPOSIT", "BALANCE", "FULL"]);

export const PaymentSchema = z.object({
  id: z.string().uuid(),
  kind: PaymentKindSchema.default("FULL"),
  status: PaymentStatusSchema,
  mpesaReceiptNumber: z.string().nullable(),
  amountKes: z.number().int().positive().nullable(),
  failureReason: z.string().nullable().optional(),
  phoneNumber: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});

export const UserSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().email(),
  role: UserRoleSchema,
  isActive: z.boolean().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
});

// ─── Slots / availability schemas ────────────────────────────────────────────

export const TimeSlotSchema = z.object({
  time: z.string(),
  available: z.boolean(),
  appointmentAt: z.string(),
  /** Who is free then */
  technicianIds: z.array(z.string()).default([]),
  /** Fits the day best: shown first, never the only choice */
  suggested: z.boolean().default(false),
});
export type TimeSlot = z.infer<typeof TimeSlotSchema>;

export const AvailableSlotsResponseSchema = z.object({
  date: z.string(),
  durationMinutes: z.number().int().positive(),
  totalSlots: z.number().int().nonnegative(),
  availableSlots: z.number().int().nonnegative(),
  slots: z.array(TimeSlotSchema),
});
export type AvailableSlotsResponse = z.infer<
  typeof AvailableSlotsResponseSchema
>;

// ─── Response schemas ───────────────────────────────────────────────────────

export const BookingServiceRefSchema = z.object({
  service: ServiceRefSchema.extend({
    category: z.string().optional(),
    durationMinutes: z.number().optional(),
    priceKes: z.number().optional(),
  }),
  technician: z.object({ id: z.string(), name: z.string() }).nullable().optional(),
});
export type BookingServiceRef = z.infer<typeof BookingServiceRefSchema>;

export const BookingHistorySchema = z.object({
  id: z.string(),
  fromStatus: BookingStatusSchema.nullable(),
  toStatus: BookingStatusSchema,
  actorType: z.string(),
  reason: z.string().nullable(),
  /** Set when the booking was rescheduled or given to another technician */
  metadata: z.object({ movedFrom: z.string(), movedTo: z.string() }).partial().nullable().optional(),
  createdAt: z.string(),
});
export type BookingHistory = z.infer<typeof BookingHistorySchema>;

/** A message to the client about this booking. */
export const BookingMessageSchema = z.object({
  id: z.string(),
  type: z.string(),
  channel: z.string(),
  status: z.string(),
  scheduledAt: z.string().nullable(),
  sentAt: z.string().nullable(),
  lastError: z.string().nullable(),
});
export type BookingMessage = z.infer<typeof BookingMessageSchema>;

export const BookingSchema = z.object({
  id: z.string().uuid(),
  reference: z.string(),
  status: BookingStatusSchema,
  paymentStatus: PaymentStatusSchema,
  appointmentAt: z.string().datetime(),
  priceKes: z.number().int().positive(),
  durationMinutes: z.number().int().positive(),
  /** A colleague's booking: the client is hidden and it can't be changed */
  limited: z.boolean().default(false),
  customer: CustomerRefSchema,
  services: z.array(BookingServiceRefSchema).optional(),
  service: ServiceRefSchema.optional(), // fallback for backward compat
  /** The one payment that matters now */
  payment: PaymentSchema.nullable().optional(),
  /** All of them: one for the full price, or a deposit and a balance */
  payments: z.array(PaymentSchema).default([]),
  refunds: z.array(z.object({ id: z.string(), amountKes: z.number(), status: z.enum(["DUE", "PAID"]) })).default([]),
  depositKes: z.number().int().nonnegative().default(0),
  depositKept: z.boolean().default(false),
  /** Set while the client still has to pay the deposit */
  holdExpiresAt: z.string().nullable().default(null),
  freeCancelUntil: z.string().nullable().default(null),
  acceptedPolicy: z.object({ acceptedAt: z.string() }).nullable().optional(),
  source: z.string().default("STAFF"),
  /** When the client came. A walk-in is here from the start */
  arrivedAt: z.string().nullable().default(null),
  /** Paid, today, and nobody has approved it */
  approvalUrgent: z.boolean().default(false),
  notes: z.string().nullable(),
  statusHistory: z.array(BookingHistorySchema).optional(),
  notifications: z.array(BookingMessageSchema).optional(),
  createdAt: z.string().datetime(),
});

export const BookingListSchema = z.array(BookingSchema);

export const CustomerSchema = z.object({
  id: z.string(),
  phone: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  totalBookings: z.number().int().nonnegative().optional(),
  /** Sent to the owner only */
  totalSpentKes: z.number().int().nonnegative().optional(),
  visits: z.number().int().nonnegative().optional(),
  lastVisitAt: z.string().nullable().optional(),
  noShowCount: z.number().int().nonnegative().optional(),
  createdAt: z.string(),
});

/** A client found by their phone number. */
export const ClientLookupSchema = z.object({ id: z.string(), name: z.string() }).nullable();

export const ServiceSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  category: ServiceCategorySchema,
  durationMinutes: z.number().int().positive(),
  priceKes: z.number().int().positive(),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
});

export const AuthResponseSchema = z.object({
  user: UserSchema,
});

export const MeResponseSchema = z.object({
  data: UserSchema,
});

export const PaginatedUsersSchema = z.object({
  data: z.array(UserSchema),
});

export const PaginatedBookingsSchema = z.object({
  data: z.array(BookingSchema),
  meta: z
    .object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      totalPages: z.number(),
      hasNextPage: z.boolean(),
      hasPrevPage: z.boolean(),
    })
    .optional(),
});

export const PaginatedCustomersSchema = z.object({
  data: z.array(CustomerSchema),
  meta: z
    .object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      totalPages: z.number(),
      hasNextPage: z.boolean(),
      hasPrevPage: z.boolean(),
    })
    .optional(),
});

export const PaginatedServicesSchema = z.object({
  data: z.array(ServiceSchema),
});

// ─── Payment transaction schemas ─────────────────────────────────────────────

/** A payment in the owner's list. */
export const PaymentRecordSchema = z.object({
  id: z.string(),
  kind: PaymentKindSchema.default("FULL"),
  bookingId: z.string(),
  phoneNumber: z.string().nullable(),
  amountKes: z.number().int().nullable(),
  status: PaymentStatusSchema,
  mpesaReceiptNumber: z.string().nullable(),
  completedAt: z.string().nullable().optional(),
  failureReason: z.string().nullable().optional(),
  metadata: z.object({ method: z.string() }).partial().nullable().optional(),
  createdAt: z.string(),
  booking: z.object({
    id: z.string(),
    reference: z.string(),
    appointmentAt: z.string(),
    customer: z.object({ id: z.string().nullable(), name: z.string() }),
  }),
});
export type PaymentRecord = z.infer<typeof PaymentRecordSchema>;

/** Money the salon still has to send back. */
export const RefundSchema = z.object({
  id: z.string(),
  amountKes: z.number().int(),
  reason: z.string(),
  createdAt: z.string(),
  payment: z.object({ id: z.string(), mpesaReceiptNumber: z.string().nullable(), phoneNumber: z.string().nullable() }),
  booking: z.object({
    id: z.string(),
    reference: z.string(),
    appointmentAt: z.string(),
    customer: z.object({ id: z.string().nullable(), name: z.string(), phone: z.string().nullable() }),
  }),
});
export type Refund = z.infer<typeof RefundSchema>;

export const PaginatedPaymentsMetaSchema = z.object({
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  totalPages: z.number(),
  hasNextPage: z.boolean(),
  hasPrevPage: z.boolean(),
});

export const PaginatedPaymentsSchema = z.object({
  data: z.array(PaymentRecordSchema),
  meta: PaginatedPaymentsMetaSchema.optional(),
});

export const DashboardStatsSchema = z.object({
  todayBookingsCount: z.number().int().nonnegative(),
  pendingCount: z.number().int().nonnegative(),
  // Salon income: the API sends it to the owner only
  todayRevenueKes: z.number().int().nonnegative().optional(),
  todayCashKes: z.number().int().nonnegative().optional(),
  unpaidKes: z.number().int().nonnegative().optional(),
  weekRevenueKes: z.number().int().nonnegative().optional(),
  monthRevenueKes: z.number().int().nonnegative().optional(),
  reviewCount: z.number().int().nonnegative().optional(),
  refundsDueCount: z.number().int().nonnegative().optional(),
  refundsDueKes: z.number().int().nonnegative().optional(),
});
export type DashboardStats = z.infer<typeof DashboardStatsSchema>;

// ─── Derived types (inferred from schemas) ──────────────────────────────────

export type Booking = z.infer<typeof BookingSchema>;
export type Customer = z.infer<typeof CustomerSchema>;
export type Service = z.infer<typeof ServiceSchema>;
export type User = z.infer<typeof UserSchema>;
export type Payment = z.infer<typeof PaymentSchema>;
export type BookingFilters = {
  tab?: "today" | "all";
  status?: string;
  search?: string;
  date?: string;
  technicianId?: string;
  from?: string;
  to?: string;
  sort?: string;
  paymentStatus?: string;
  awaitingDeposit?: boolean;
  page?: number;
  limit?: number;
};
// ─── Public website (unauthenticated /public endpoints) ─────────────────────

/** Category is a plain string here: the API may return categories the staff app hides. */
export const PublicServiceSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  category: z.string(),
  priceKes: z.number().int().nonnegative(),
  durationMinutes: z.number().int().positive(),
});
export type PublicService = z.infer<typeof PublicServiceSchema>;

export const PublicTechnicianSchema = z.object({
  id: z.string(),
  name: z.string(),
  serviceIds: z.array(z.string()),
});
export type PublicTechnician = z.infer<typeof PublicTechnicianSchema>;

export const PublicBookingSchema = z.object({
  reference: z.string(),
  status: z.string(),
  paymentStatus: z.string(),
  /** Why the last payment didn't go through */
  paymentMessage: z.string().nullable(),
  promptOpen: z.boolean(),
  receiptNumber: z.string().nullable(),
  appointmentAt: z.string(),
  durationMinutes: z.number().int(),
  priceKes: z.number().int(),
  services: z.array(z.object({ name: z.string() })),
  technicianName: z.string().nullable(),
  hasEmail: z.boolean(),
  canPay: z.boolean(),
  canChange: z.boolean(),
  /** False once the free time has passed on a booking with a deposit */
  canReschedule: z.boolean(),
  amountDueKes: z.number().int(),
  deposit: z
    .object({
      amountKes: z.number().int(),
      isPaid: z.boolean(),
      isKept: z.boolean(),
      payBy: z.string().nullable(),
      hasExpired: z.boolean(),
      freeCancelUntil: z.string().nullable(),
      lostIfCancelled: z.boolean(),
    })
    .nullable(),
  refund: z.object({ amountKes: z.number().int(), isPaid: z.boolean() }).nullable(),
});
export type PublicBooking = z.infer<typeof PublicBookingSchema>;

/** What a client must know before booking. `text` is empty while deposits are off. */
export const PublicBookingRulesSchema = z.object({
  depositsEnabled: z.boolean(),
  depositPercent: z.number(),
  holdMinutes: z.number(),
  freeCancelHours: z.number(),
  minimumNoticeMinutes: z.number(),
  maxAdvanceDays: z.number(),
  version: z.string(),
  text: z.array(z.string()),
});
export type PublicBookingRules = z.infer<typeof PublicBookingRulesSchema>;

/** The salon's own rules, set by the owner. */
export const SalonRulesSchema = z.object({
  depositsEnabled: z.boolean(),
  depositPercent: z.number(),
  holdMinutes: z.number(),
  freeCancelHours: z.number(),
  minimumNoticeMinutes: z.number(),
  maxAdvanceDays: z.number(),
  cleanUpMinutes: z.number(),
  pedicureChairs: z.number().nullable(),
  autoApprove: z.boolean(),
  leaveDaysPerYear: z.number(),
});
export type SalonRules = z.infer<typeof SalonRulesSchema>;

// ─── Technicians and the day calendar ───────────────────────────────────────

export const WorkingHoursSchema = z.object({
  dayOfWeek: z.number().int(),
  startTime: z.string(),
  endTime: z.string(),
  breakStart: z.string().nullable(),
  breakEnd: z.string().nullable(),
  isWorking: z.boolean(),
});
export type WorkingHours = z.infer<typeof WorkingHoursSchema>;

export const TimeOffTypeSchema = z.enum(["LEAVE", "SICK", "OTHER"]);
export type TimeOffType = z.infer<typeof TimeOffTypeSchema>;

export const DayChangeSchema = z.object({
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  breakStart: z.string().nullable(),
  breakEnd: z.string().nullable(),
  isWorking: z.boolean(),
});
export type DayChange = z.infer<typeof DayChangeSchema>;

export const TimeOffRequestSchema = z.object({
  id: z.string(),
  technicianId: z.string(),
  type: TimeOffTypeSchema,
  status: z.enum(["WAITING", "APPROVED", "REFUSED", "WITHDRAWN"]),
  startsAt: z.string(),
  endsAt: z.string(),
  note: z.string().nullable(),
  answer: z.string().nullable(),
});
export type TimeOffRequest = z.infer<typeof TimeOffRequestSchema>;

export const LeaveSchema = z.object({ year: z.number(), allowance: z.number(), taken: z.number(), left: z.number(), sickDays: z.number() });

/** Bookings of someone who is off, and who could take each one. */
export const CoverSchema = z.object({
  technician: z.object({ id: z.string(), name: z.string() }),
  date: z.string(),
  bookings: z.array(
    z.object({
      id: z.string(),
      reference: z.string(),
      appointmentAt: z.string(),
      durationMinutes: z.number(),
      customer: z.object({ id: z.string().nullable(), name: z.string(), phone: z.string().nullable() }),
      services: z.array(z.string()),
      freeTechnicians: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
  ),
});
export type CoverBooking = z.infer<typeof CoverSchema>["bookings"][number];

export const TechnicianSchema = z.object({
  id: z.string(),
  name: z.string(),
  userId: z.string().nullable(),
  isActive: z.boolean(),
  sortOrder: z.number(),
  serviceIds: z.array(z.string()),
  workingHours: z.array(WorkingHoursSchema),
  timeOff: z.array(
    z.object({ id: z.string(), startsAt: z.string(), endsAt: z.string(), note: z.string().nullable(), type: TimeOffTypeSchema.nullable().default(null) }),
  ),
  /** Dates from today on that differ from the normal week */
  dayChanges: z.array(DayChangeSchema).default([]),
  /** Owner only. Empty means the salon's number */
  leaveDays: z.number().nullable().optional(),
  /** Owner only: the Mondays of weeks with no rest day */
  weeksWithoutRest: z.array(z.string()).default([]),
});
export type Technician = z.infer<typeof TechnicianSchema>;

export const TeamMemberSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: UserRoleSchema,
  isActive: z.boolean(),
  hasPassword: z.boolean(),
  linkExpiresAt: z.string().nullable(),
  technician: z.object({ id: z.string(), name: z.string() }).nullable(),
});
export type TeamMember = z.infer<typeof TeamMemberSchema>;

/** The token is shown once, as part of a link. */
export const NewLinkSchema = z.object({ member: TeamMemberSchema, token: z.string() });
export type NewLink = z.infer<typeof NewLinkSchema>;

export const CalendarEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(["BOOKING", "WALK_IN", "TIME_OFF"]),
  startsAt: z.string(),
  endsAt: z.string(),
  /** End of clean-up time */
  busyUntil: z.string(),
  note: z.string().nullable(),
  booking: z
    .object({
      id: z.string(),
      reference: z.string(),
      status: BookingStatusSchema,
      paymentStatus: PaymentStatusSchema,
      priceKes: z.number(),
      notes: z.string().nullable(),
      depositPaid: z.boolean().default(false),
      awaitingDeposit: z.boolean().default(false),
      limited: z.boolean().default(false),
      arrivedAt: z.string().nullable().default(null),
      customer: CustomerRefSchema,
      services: z.array(z.object({ name: z.string(), category: z.string() })),
    })
    .nullable(),
});
export type CalendarEntry = z.infer<typeof CalendarEntrySchema>;

export const CalendarDaySchema = z.object({
  date: z.string(),
  salon: z.object({ isOpen: z.boolean(), openTime: z.string().nullable(), closeTime: z.string().nullable() }),
  technicians: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      userId: z.string().nullable(),
      hours: z
        .object({ startTime: z.string(), endTime: z.string(), breakStart: z.string().nullable(), breakEnd: z.string().nullable() })
        .nullable(),
      entries: z.array(CalendarEntrySchema),
    }),
  ),
});
export type CalendarDay = z.infer<typeof CalendarDaySchema>;
export type CalendarTechnician = CalendarDay["technicians"][number];

/** When free time ends: at a booking or break, or because the technician finishes for the day. */
const FreeUntilSchema = z.object({ at: z.string(), closes: z.boolean() });

export const WalkInListSchema = z.object({
  counts: z.object({ came: z.number(), served: z.number(), waiting: z.number(), left: z.number() }),
  /** In the order they came */
  waiting: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
      cameAt: z.string(),
      calledAt: z.string().nullable(),
      services: z.array(z.object({ id: z.string(), name: z.string() })),
      priceKes: z.number(),
      hasPhone: z.boolean(),
      sms: z.string().nullable(),
      /** Null when there is no time left today */
      turn: z
        .object({ technicianId: z.string(), technicianName: z.string(), start: z.string(), isNow: z.boolean(), freeUntil: FreeUntilSchema.nullable() })
        .nullable(),
    }),
  ),
});
export type WaitingPerson = z.infer<typeof WalkInListSchema>["waiting"][number];

/** Who could take someone who just came, and when. */
export const WalkInOptionsSchema = z.object({
  minutes: z.number(),
  priceKes: z.number(),
  cleanUpMinutes: z.number(),
  waiting: z.number(),
  isOpen: z.boolean(),
  suggestedId: z.string().nullable(),
  technicians: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      start: z.string().nullable(),
      canStartNow: z.boolean(),
      until: FreeUntilSchema.nullable(),
      gap: z.object({ from: z.string(), until: z.string(), closes: z.boolean() }).nullable(),
      /** Someone on the waiting list who is due in that gap */
      ahead: z.object({ name: z.string().nullable() }).nullable(),
      closes: z.string(),
    }),
  ),
});
export type WalkInOptions = z.infer<typeof WalkInOptionsSchema>;
export type WalkInTechnician = WalkInOptions["technicians"][number];

/** What marking a late client as a no-show would free. */
export const IfFreedSchema = z.object({
  free: z.object({ until: z.string(), closes: z.boolean() }).nullable(),
  next: z.object({ id: z.string(), name: z.string().nullable(), services: z.array(z.string()), doneAt: z.string() }).nullable(),
});

export const BusinessHoursSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  openTime: z.string(),
  closeTime: z.string(),
  isActive: z.boolean(),
});
export type BusinessHoursEntry = z.infer<typeof BusinessHoursSchema>;
