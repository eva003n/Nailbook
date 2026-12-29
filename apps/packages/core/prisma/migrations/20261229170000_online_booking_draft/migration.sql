-- CreateEnum
CREATE TYPE "TimeOffType" AS ENUM ('LEAVE', 'SICK', 'OTHER');

-- CreateEnum
CREATE TYPE "TimeOffStatus" AS ENUM ('WAITING', 'APPROVED', 'REFUSED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "BookingSource" AS ENUM ('WEBSITE', 'STAFF');

-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('DEPOSIT', 'BALANCE', 'FULL');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('DUE', 'PAID');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'BOOKING_DELAYED';
ALTER TYPE "NotificationType" ADD VALUE 'APPROVAL_WAITING';
ALTER TYPE "NotificationType" ADD VALUE 'DEPOSIT_RECEIVED';
ALTER TYPE "NotificationType" ADD VALUE 'REFUND_DUE';

-- DropIndex
DROP INDEX "payments_booking_id_key";

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "approval_alerted_at" TIMESTAMP(3),
ADD COLUMN     "deposit_kept" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "deposit_kes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "free_cancel_until" TIMESTAMP(3),
ADD COLUMN     "hold_expires_at" TIMESTAMP(3),
ADD COLUMN     "source" "BookingSource" NOT NULL DEFAULT 'STAFF';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "kind" "PaymentKind" NOT NULL DEFAULT 'FULL';

-- AlterTable
ALTER TABLE "technicians" ADD COLUMN     "leave_days" INTEGER;

-- CreateTable
CREATE TABLE "technician_day_changes" (
    "id" TEXT NOT NULL,
    "technician_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "break_start" TEXT,
    "break_end" TEXT,
    "is_working" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technician_day_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "time_off_requests" (
    "id" TEXT NOT NULL,
    "technician_id" TEXT NOT NULL,
    "type" "TimeOffType" NOT NULL DEFAULT 'OTHER',
    "status" "TimeOffStatus" NOT NULL DEFAULT 'WAITING',
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "answer" TEXT,
    "answered_by_id" TEXT,
    "answered_at" TIMESTAMP(3),
    "calendar_entry_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "time_off_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salon_settings" (
    "id" TEXT NOT NULL DEFAULT 'salon',
    "deposits_enabled" BOOLEAN NOT NULL DEFAULT false,
    "deposit_percent" INTEGER NOT NULL DEFAULT 50,
    "hold_minutes" INTEGER NOT NULL DEFAULT 15,
    "free_cancel_hours" INTEGER NOT NULL DEFAULT 24,
    "minimum_notice_minutes" INTEGER NOT NULL DEFAULT 120,
    "max_advance_days" INTEGER NOT NULL DEFAULT 30,
    "clean_up_minutes" INTEGER NOT NULL DEFAULT 15,
    "pedicure_chairs" INTEGER,
    "auto_approve" BOOLEAN NOT NULL DEFAULT false,
    "leave_days_per_year" INTEGER NOT NULL DEFAULT 21,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salon_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accepted_policies" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "values" JSONB NOT NULL,
    "accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "accepted_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "payment_id" TEXT NOT NULL,
    "amount_kes" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'DUE',
    "paid_by_id" TEXT,
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "technician_day_changes_technician_id_date_key" ON "technician_day_changes"("technician_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "time_off_requests_calendar_entry_id_key" ON "time_off_requests"("calendar_entry_id");

-- CreateIndex
CREATE INDEX "time_off_requests_technician_id_starts_at_idx" ON "time_off_requests"("technician_id", "starts_at");

-- CreateIndex
CREATE INDEX "time_off_requests_status_idx" ON "time_off_requests"("status");

-- CreateIndex
CREATE UNIQUE INDEX "accepted_policies_booking_id_key" ON "accepted_policies"("booking_id");

-- CreateIndex
CREATE INDEX "refunds_status_created_at_idx" ON "refunds"("status", "created_at");

-- CreateIndex
CREATE INDEX "refunds_booking_id_idx" ON "refunds"("booking_id");

-- CreateIndex
CREATE INDEX "bookings_hold_expires_at_idx" ON "bookings"("hold_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_booking_id_kind_key" ON "payments"("booking_id", "kind");

-- AddForeignKey
ALTER TABLE "technician_day_changes" ADD CONSTRAINT "technician_day_changes_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "technicians"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_off_requests" ADD CONSTRAINT "time_off_requests_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "technicians"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_off_requests" ADD CONSTRAINT "time_off_requests_answered_by_id_fkey" FOREIGN KEY ("answered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_off_requests" ADD CONSTRAINT "time_off_requests_calendar_entry_id_fkey" FOREIGN KEY ("calendar_entry_id") REFERENCES "calendar_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accepted_policies" ADD CONSTRAINT "accepted_policies_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_paid_by_id_fkey" FOREIGN KEY ("paid_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── Written by hand: rules Prisma's schema can't describe ───────────────────

-- The first-draft salon rules. Deposits stay off until the owner switches them on.
INSERT INTO "salon_settings" ("id", "updated_at") VALUES ('salon', now());

ALTER TABLE "salon_settings"
  ADD CONSTRAINT "salon_settings_one_row" CHECK ("id" = 'salon'),
  ADD CONSTRAINT "salon_settings_sensible" CHECK (
    "deposit_percent" BETWEEN 1 AND 100 AND "hold_minutes" BETWEEN 5 AND 120
    AND "free_cancel_hours" BETWEEN 0 AND 168 AND "minimum_notice_minutes" BETWEEN 0 AND 10080
    AND "max_advance_days" BETWEEN 1 AND 365 AND "clean_up_minutes" BETWEEN 0 AND 120
    AND ("pedicure_chairs" IS NULL OR "pedicure_chairs" >= 1) AND "leave_days_per_year" BETWEEN 0 AND 366
  );

ALTER TABLE "technicians" ADD CONSTRAINT "technicians_leave_days_valid" CHECK ("leave_days" IS NULL OR "leave_days" BETWEEN 0 AND 366);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_deposit_valid" CHECK ("deposit_kes" BETWEEN 0 AND "price_kes");
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_amount_valid" CHECK ("amount_kes" > 0);
ALTER TABLE "time_off_requests" ADD CONSTRAINT "time_off_requests_times_valid" CHECK ("ends_at" > "starts_at");
ALTER TABLE "technician_day_changes" ADD CONSTRAINT "technician_day_changes_date_valid" CHECK ("date" ~ '^\d{4}-\d{2}-\d{2}$');

-- A payment can be waiting for one refund only.
CREATE UNIQUE INDEX "refunds_one_due_per_payment" ON "refunds" ("payment_id") WHERE "status" = 'DUE';

-- A changed day replaces that day's normal break.
CREATE OR REPLACE FUNCTION "calendar_entries_check_break"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  starts timestamp := (NEW."starts_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Nairobi';
  busy timestamp := (NEW."busy_until" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Nairobi';
  break_start text;
  break_end text;
BEGIN
  SELECT c."break_start", c."break_end" INTO break_start, break_end
  FROM "technician_day_changes" c
  WHERE c."technician_id" = NEW."technician_id" AND c."date" = to_char(starts, 'YYYY-MM-DD');
  IF NOT FOUND THEN
    SELECT h."break_start", h."break_end" INTO break_start, break_end
    FROM "technician_working_hours" h
    WHERE h."technician_id" = NEW."technician_id" AND h."day_of_week" = EXTRACT(DOW FROM starts)::int;
  END IF;
  IF break_start IS NOT NULL AND break_end IS NOT NULL
     AND starts < starts::date + break_end::time AND busy > starts::date + break_start::time THEN
    RAISE EXCEPTION 'calendar_entries_break: this time runs into the technician''s break' USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END $$;
