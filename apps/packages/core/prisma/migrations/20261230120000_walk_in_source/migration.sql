-- On their own, because PostgreSQL can't use a new value in the migration that adds it.
ALTER TYPE "BookingSource" ADD VALUE 'WALK_IN';
ALTER TYPE "NotificationType" ADD VALUE 'WALK_IN_TURN';
