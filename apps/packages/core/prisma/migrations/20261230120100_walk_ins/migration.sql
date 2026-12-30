-- Walk-ins (FR-WK-01 to 14). Adds to the double-booking rules and changes none of them.

-- CreateEnum
CREATE TYPE "WalkInStatus" AS ENUM ('WAITING', 'CALLED', 'STARTED', 'LEFT');

-- CreateEnum
CREATE TYPE "WalkInLeftReason" AS ENUM ('TOO_LONG', 'NO_ANSWER', 'OTHER', 'NOT_RECORDED');

-- CreateEnum
CREATE TYPE "WalkInChoiceReason" AS ENUM ('ASKED_FOR', 'COULD_NOT', 'OTHER');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "arrived_at" TIMESTAMP(3),
ADD COLUMN     "finished_at" TIMESTAMP(3),
ALTER COLUMN "customer_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "walk_in_id" TEXT,
ALTER COLUMN "booking_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "walk_ins" (
    "id" TEXT NOT NULL,
    "status" "WalkInStatus" NOT NULL DEFAULT 'WAITING',
    "came_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "added_by_id" TEXT,
    "name" TEXT,
    "phone" TEXT,
    "customer_id" TEXT,
    "asked_for_id" TEXT,
    "first_told_for" TIMESTAMP(3),
    "called_at" TIMESTAMP(3),
    "suggested_id" TEXT,
    "chosen_id" TEXT,
    "choice_why" "WalkInChoiceReason",
    "left_at" TIMESTAMP(3),
    "left_reason" "WalkInLeftReason",
    "booking_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "walk_ins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "walk_in_services" (
    "walk_in_id" TEXT NOT NULL,
    "service_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "walk_in_services_pkey" PRIMARY KEY ("walk_in_id","service_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "walk_ins_booking_id_key" ON "walk_ins"("booking_id");

-- CreateIndex
CREATE INDEX "walk_ins_status_came_at_idx" ON "walk_ins"("status", "came_at");

-- CreateIndex
CREATE INDEX "walk_ins_came_at_idx" ON "walk_ins"("came_at");

-- CreateIndex
CREATE INDEX "notifications_walk_in_id_idx" ON "notifications"("walk_in_id");

-- AddForeignKey
ALTER TABLE "walk_ins" ADD CONSTRAINT "walk_ins_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_ins" ADD CONSTRAINT "walk_ins_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_ins" ADD CONSTRAINT "walk_ins_asked_for_id_fkey" FOREIGN KEY ("asked_for_id") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_ins" ADD CONSTRAINT "walk_ins_suggested_id_fkey" FOREIGN KEY ("suggested_id") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_ins" ADD CONSTRAINT "walk_ins_chosen_id_fkey" FOREIGN KEY ("chosen_id") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_ins" ADD CONSTRAINT "walk_ins_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_services" ADD CONSTRAINT "walk_in_services_walk_in_id_fkey" FOREIGN KEY ("walk_in_id") REFERENCES "walk_ins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_services" ADD CONSTRAINT "walk_in_services_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "nail_services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_walk_in_id_fkey" FOREIGN KEY ("walk_in_id") REFERENCES "walk_ins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules written by hand, because Prisma's schema can't describe them.

-- Only a walk-in may have a booking without a client: everyone else must be reachable.
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_client_known" CHECK ("customer_id" IS NOT NULL OR "source" = 'WALK_IN');

ALTER TABLE "walk_ins"
  ADD CONSTRAINT "walk_ins_started_has_booking" CHECK (("status" = 'STARTED') = ("booking_id" IS NOT NULL)),
  ADD CONSTRAINT "walk_ins_left_has_reason" CHECK (("status" = 'LEFT') = ("left_reason" IS NOT NULL));

-- A message is about a booking or a walk-in, never both or neither.
ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_one_subject" CHECK (num_nonnulls("booking_id", "walk_in_id") = 1);
