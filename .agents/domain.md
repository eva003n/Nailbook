# Domain Rules — Bookings & Payments

## Bookings

### Slot availability
```
available slots (per technician) = working hours − active calendar entries
```
- Calendar entries are bookings, walk-ins, breaks, time off and closures, including clean-up time.
- Opening and working hours are EAT (`Africa/Nairobi`). Convert to UTC before storing.
- Re-validate at the moment of booking creation — never trust client-sent slot data alone.

### Double-booking prevention
1. Application check: gives a friendly error.
2. Database: exclusion constraint on technician + time range over active calendar entries. **This is the guarantee.**

Built; see `DATABASE_DESIGN.md`. Every active booking needs a calendar entry, saved in the same transaction. Do not add a unique index on `appointment_at`: it blocks other technicians and misses partial overlaps. Do not use Redis for slot locks.

### Booking state changes
- Every transition writes a row to `booking_status_history` and `audit_logs` in the same transaction.
- Cancelling or rescheduling a booking must cancel its scheduled SMS reminders. Rescheduling keeps the booking's status.
- Rescheduling schedules new reminder jobs after cancelling the old ones.

### Who sees a client
- The owner and receptionist see every client (`seesAllClients`). The receptionist can record cash, but only the owner settles a payment in review.
- Technicians see colleagues' bookings without the client's details. The rule lives in `bookings.access.ts`: pass bookings through `forViewer`, filter with `ownBookings`, and guard changes with `requireOwnBooking`.
- Never send technicians the client's id on a colleague's booking. With it, they could book the client for themselves and see the rest.

## Payments

### STK Push
- Initiate async via BullMQ — never inline.
- Save the attempt (`payment_transactions`) before sending, and put its ID at the end of that prompt's callback address. Without it, a prompt that got no reply could be paid but never matched.
- After Daraja responds, save its `checkoutRequestId` on the attempt and the payment. If saving fails, retry the save, never the prompt.
- Prompt known not to be sent (sign-in failed, no connection, rejected): max 2 retries, 10s apart, then mark the payment `FAILED`.
- No answer within 30s: never resend automatically, because the prompt may be on the phone and the client could pay twice. The payment stays `PENDING`; the client can ask again after 90s, and the sweep expires it after 10 minutes.
- Don't send once the booking is cancelled or its hold has ended. Mark the payment `EXPIRED`.

### Callback processing
- Match by Daraja's `checkoutRequestId` first. Only if it is unknown, use the attempt ID from the callback address, and only for an attempt that has no `checkoutRequestId` yet.
- Idempotency check on `mpesaReceiptNumber` before any DB write.
- Record the result whatever the booking's status. Never drop a payment.
- Verify the callback amount against the payment's own amount. Mismatch → review list, alert owner, do not confirm booking. Never mark received money as failed.
- All processing inside a single Prisma transaction: `PaymentTransaction` INSERT + `Payment` UPDATE + `Booking` UPDATE.

### payment_transactions
Append-only. Never UPDATE a row. Each STK Push attempt creates a new row with an incremented `attemptNumber`.

### Manual payment (cash)
Owner can mark a booking as paid via `POST /bookings/:id/mark-paid` with `{ method: "CASH" }`. Creates a `Payment` record with `mpesaReceiptNumber: null`.
