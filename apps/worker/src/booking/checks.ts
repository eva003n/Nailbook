/** Runs every minute: frees unpaid times, and chases paid bookings nobody has approved. */
import { BookingApplicationService, claimLateApprovals } from "@nailbook/core";
import { log as logger, prisma } from "../lib/index.js";
import { publishEvent } from "../lib/events.js";
import { notifications } from "../notification/service.js";
import { queryPrompt } from "../payment/daraja.js";
import { saveResult } from "../payment/record.js";

const log = logger.child({ module: "job:booking-checks" });
const bookings = new BookingApplicationService(prisma);

export async function runBookingChecks(): Promise<void> {
  // The client may have paid a moment ago, so M-Pesa is asked before a time is freed.
  const released = await bookings.releaseExpired(async (checkoutRequestId) => {
    try {
      const { resultCode } = await queryPrompt(checkoutRequestId);
      await saveResult(checkoutRequestId, resultCode);
    } catch (error) {
      log.warn({ event: "hold.unanswered", checkoutRequestId, error: String(error) }, "M-Pesa has no answer yet for a held time");
      throw error;
    }
  });
  for (const bookingId of released) {
    log.info({ event: "hold.released", bookingId }, "Deposit not paid, time freed");
    await publishEvent("booking.cancelled", { bookingId });
  }

  for (const bookingId of await claimLateApprovals(prisma)) await notifications.notify("APPROVAL_WAITING", bookingId);
}
