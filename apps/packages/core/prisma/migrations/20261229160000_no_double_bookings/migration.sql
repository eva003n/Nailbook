-- The rules that prevent double bookings. Written by hand, because Prisma's
-- schema can't describe them. The `init` migration was generated from that
-- schema, so it left them out. Never remove them.
--
-- This fails if bookings already overlap. Run `db:check-bookings` first.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Free the time of bookings that no longer need it, before the rules start.
UPDATE "calendar_entries" e SET "is_active" = false
FROM "bookings" b
WHERE b."id" = e."booking_id" AND e."is_active"
  AND (b."deleted_at" IS NOT NULL OR b."status" IN ('CANCELLED', 'NO_SHOW'));

-- 2. One technician, one thing at a time. Touching is allowed.
ALTER TABLE "calendar_entries"
  ADD CONSTRAINT "calendar_entries_times_valid" CHECK ("ends_at" > "starts_at" AND "busy_until" >= "ends_at"),
  ADD CONSTRAINT "calendar_entries_booking_required" CHECK ("kind" <> 'BOOKING' OR "booking_id" IS NOT NULL),
  ADD CONSTRAINT "calendar_entries_no_overlap" EXCLUDE USING gist (
    "technician_id" WITH =,
    tsrange("starts_at", "busy_until", '[)') WITH &&
  ) WHERE ("is_active");

-- 3. A visit can't run into the technician's break. Reported like an overlap
--    (23P01), so the app tries the next technician.
CREATE FUNCTION "calendar_entries_check_break"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  starts timestamp := (NEW."starts_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Nairobi';
  busy timestamp := (NEW."busy_until" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Nairobi';
BEGIN
  IF EXISTS (
    SELECT 1 FROM "technician_working_hours" h
    WHERE h."technician_id" = NEW."technician_id"
      AND h."day_of_week" = EXTRACT(DOW FROM starts)::int
      AND h."break_start" IS NOT NULL AND h."break_end" IS NOT NULL
      AND starts < starts::date + h."break_end"::time
      AND busy > starts::date + h."break_start"::time
  ) THEN
    RAISE EXCEPTION 'calendar_entries_break: this time runs into the technician''s break' USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "calendar_entries_break"
  BEFORE INSERT OR UPDATE OF "technician_id", "starts_at", "ends_at", "busy_until", "is_active" ON "calendar_entries"
  FOR EACH ROW WHEN (NEW."is_active" AND NEW."kind" IN ('BOOKING', 'WALK_IN'))
  EXECUTE FUNCTION "calendar_entries_check_break"();

-- 4. Cancelling frees the time and bringing a booking back takes it again.
CREATE FUNCTION "bookings_sync_calendar"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  blocks boolean := NEW."deleted_at" IS NULL AND NEW."status" NOT IN ('CANCELLED', 'NO_SHOW');
BEGIN
  UPDATE "calendar_entries" SET "is_active" = blocks, "updated_at" = now()
  WHERE "booking_id" = NEW."id" AND "is_active" <> blocks;
  RETURN NULL;
END $$;

CREATE TRIGGER "bookings_sync_calendar"
  AFTER UPDATE OF "status", "deleted_at" ON "bookings"
  FOR EACH ROW EXECUTE FUNCTION "bookings_sync_calendar"();

-- 5. An open booking always has calendar time that matches it. Checked when the
--    transaction ends, so both can change together.
CREATE FUNCTION "assert_booking_has_calendar_entry"(booking text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "bookings" b
    WHERE b."id" = booking AND b."deleted_at" IS NULL
      AND b."status" IN ('PENDING', 'APPROVED', 'RESCHEDULED')
      AND NOT EXISTS (
        SELECT 1 FROM "calendar_entries" e
        WHERE e."booking_id" = b."id" AND e."is_active"
          AND e."starts_at" = b."appointment_at"
          AND e."ends_at" = b."appointment_at" + make_interval(mins => b."duration_minutes")
      )
  ) THEN
    RAISE EXCEPTION 'Booking % has no matching calendar entry', booking USING ERRCODE = '23514';
  END IF;
END $$;

CREATE FUNCTION "bookings_check_calendar_entry"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "assert_booking_has_calendar_entry"(NEW."id");
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER "bookings_require_calendar_entry"
  AFTER INSERT OR UPDATE OF "status", "appointment_at", "duration_minutes", "deleted_at" ON "bookings"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "bookings_check_calendar_entry"();

CREATE FUNCTION "calendar_entries_check_booking"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."booking_id" IS NOT NULL THEN
    PERFORM "assert_booking_has_calendar_entry"(OLD."booking_id");
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER "calendar_entries_keep_booking"
  AFTER UPDATE OR DELETE ON "calendar_entries"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "calendar_entries_check_booking"();
