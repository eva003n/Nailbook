import { describe, expect, it } from "vitest";
import { CLIENT_EMAILS, CLIENT_SMS, reassignedAlert, reminderSms, SMS_LENGTH, STAFF_ALERTS, type MessageContext } from "./messages.js";

const context = (over: Partial<MessageContext> = {}): MessageContext => ({
  salonName: "Nailbook", webUrl: "https://nailbook.co.ke", reference: "NB-ABC123", customerName: "Jane", services: "Gel",
  technicianName: "Njeri", appointmentAt: new Date("2027-01-14T11:00:00.000Z"), amountKes: 1500, paidKes: 750, receiptNumber: null, approved: true, ...over,
});

describe("client SMS", () => {
  it("says what happened, when, and where to change it", () => {
    expect(CLIENT_SMS.BOOKING_CONFIRMED!(context())).toBe(
      "Nailbook: your booking is confirmed for Thu 14 Jan, 2:00 PM. View, change or cancel: https://nailbook.co.ke/my-booking?ref=NB-ABC123",
    );
    expect(CLIENT_SMS.BOOKING_CANCELLED!(context())).toContain("your booking for Thu 14 Jan, 2:00 PM is cancelled.");
    expect(CLIENT_SMS.BOOKING_RESCHEDULED!(context())).toContain("is rescheduled to Thu 14 Jan, 2:00 PM. View");
  });

  it("new messages fit one SMS, even for the longest date", () => {
    const m = context({ appointmentAt: new Date("2027-09-22T09:45:00.000Z"), delayMinutes: 120 });
    expect(CLIENT_SMS.DEPOSIT_RECEIVED!(m)).toContain("deposit received for Wed 22 Sept, 12:45 PM. We'll text you once it's approved.");
    expect(CLIENT_SMS.BOOKING_DELAYED!(m)).toContain("running about 120 minutes late");
    for (const text of [CLIENT_SMS.DEPOSIT_RECEIVED!(m), CLIENT_SMS.BOOKING_DELAYED!(m)]) expect(text.length).toBeLessThanOrEqual(SMS_LENGTH);
  });

  it("a rescheduled booking that isn't approved yet says so", () => {
    expect(CLIENT_SMS.BOOKING_RESCHEDULED!(context({ approved: false }))).toContain("once it's approved");
  });

  it("names the new technician when the time stays the same", () => {
    const m = context({ technicianName: "Aisha", technicianOnly: true });
    expect(CLIENT_SMS.BOOKING_RESCHEDULED!(m)).toContain("Nailbook: your technician is now Aisha, for Thu 14 Jan, 2:00 PM. View");
    expect(CLIENT_EMAILS.BOOKING_RESCHEDULED!(m)).toMatchObject({ subject: "Your technician is now Aisha" });
    expect(STAFF_ALERTS.BOOKING_RESCHEDULED!(m)).toEqual({ subject: "Technician changed", text: "Jane is now with Aisha, Thu 14 Jan, 2:00 PM" });
    const long = CLIENT_SMS.BOOKING_RESCHEDULED!(context({ technicianOnly: true, approved: false }));
    expect(long).toContain("once it's approved. Reference NB-ABC123.");
    expect(long.length).toBeLessThanOrEqual(SMS_LENGTH);
  });

  it("leaves the reason out", () => {
    expect(CLIENT_SMS.BOOKING_CANCELLED!(context({ reason: "Private" }))).not.toContain("Private");
  });

  it("isn't sent for a request without a deposit, or for a final payment", () => {
    expect(Object.keys(CLIENT_SMS).sort()).toEqual([
      "BOOKING_CANCELLED", "BOOKING_CONFIRMED", "BOOKING_DELAYED", "BOOKING_RESCHEDULED", "DEPOSIT_RECEIVED",
    ]);
  });

  it("fits one plain SMS, using the reference when the link is too long", () => {
    const m = context({ salonName: "Mrembo Náils 💅", webUrl: `https://${"long".repeat(20)}.co.ke`, approved: false });
    for (const text of [reminderSms(m), ...Object.values(CLIENT_SMS).map((write) => write(m))]) {
      expect(text.length).toBeLessThanOrEqual(SMS_LENGTH);
      expect(text).toMatch(/^[\x20-\x7E]+$/);
      expect(text).toContain("Reference NB-ABC123.");
    }
  });
});

it("tells the previous technician which visit they lost", () => {
  expect(reassignedAlert(context(), new Date("2027-01-13T07:00:00.000Z")).text).toBe("Jane, Gel, Wed 13 Jan, 10:00 AM is no longer yours.");
});
