/**
 * Lists upcoming bookings a person should look at before release 1 goes live:
 * ones that overlap, and ones outside opening hours now that hours are read as
 * Nairobi time. It only reads. Works before and after the migration.
 *
 *   DATABASE_URL=... pnpm --filter ./apps/packages/core db:check-bookings
 */
import pg from "pg";
import { formatNairobi, fromNairobi, nairobiDate, nairobiWeekday } from "../src/utils/time";

interface Row {
  reference: string;
  name: string;
  phone: string;
  starts_at: Date;
  minutes: number;
}

// Prisma stores UTC in "timestamp without time zone"; read it back as UTC.
pg.types.setTypeParser(1114, (value) => new Date(`${value.replace(" ", "T")}Z`));

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL first");
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const client = new pg.Client({ connectionString: url, ...(local ? {} : { ssl: { rejectUnauthorized: false } }) });
await client.connect();

try {
  await client.query("BEGIN TRANSACTION READ ONLY");
  const { rows } = await client.query<Row>(`
    SELECT b.reference, c.name, c.phone, b.appointment_at AS starts_at, b.duration_minutes AS minutes
    FROM bookings b JOIN customers c ON c.id = b.customer_id
    WHERE b.deleted_at IS NULL AND b.status::text IN ('PENDING', 'APPROVED', 'RESCHEDULED')
      AND b.appointment_at >= (now() AT TIME ZONE 'UTC')
    ORDER BY b.appointment_at`);
  const hours = (await client.query<{ day_of_week: number; open_time: string; close_time: string; is_active: boolean }>(
    "SELECT day_of_week, open_time, close_time, is_active FROM business_hours")).rows;

  const end = (r: Row) => new Date(r.starts_at.getTime() + r.minutes * 60_000);
  const line = (r: Row) => `  ${r.reference}  ${formatNairobi(r.starts_at)}  ${r.minutes} min  ${r.name}  +${r.phone}`;

  const outside = rows.filter((r) => {
    const day = hours.find((h) => h.day_of_week === nairobiWeekday(r.starts_at));
    const date = nairobiDate(r.starts_at);
    return !day?.is_active || r.starts_at < fromNairobi(date, day.open_time) || end(r) > fromNairobi(date, day.close_time);
  });
  const overlapping = rows.filter((a) => rows.some((b) => a !== b && a.starts_at < end(b) && end(a) > b.starts_at));

  console.log(`Checked ${rows.length} upcoming bookings.`);
  console.log(`\nOutside opening hours (Nairobi time): ${outside.length}`);
  outside.forEach((r) => console.log(line(r)));
  console.log(`\nAt the same time as another booking: ${overlapping.length}`);
  overlapping.forEach((r) => console.log(line(r)));
  if (overlapping.length > 0) console.log("\nBefore the migration, reschedule or cancel these: it stops while upcoming bookings overlap.");
} finally {
  await client.end();
}
