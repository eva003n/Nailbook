/**
 * Every message the salon sends, and who gets it.
 *
 * Clients get an SMS, because every client gives a phone number. Those who gave
 * an email address also get an email. Staff get push notifications.
 */
import type { NotificationContent } from "../types.js";
import { formatNairobi } from "../utils/time.js";

export type BookingEvent =
  | "BOOKING_CREATED"
  | "BOOKING_CONFIRMED"
  | "BOOKING_CANCELLED"
  | "BOOKING_RESCHEDULED"
  | "BOOKING_DELAYED"
  | "APPROVAL_WAITING"
  | "DEPOSIT_RECEIVED"
  | "REFUND_DUE"
  | "PAYMENT_RECEIVED"
  | "PAYMENT_REVIEW";

export interface MessageContext {
  salonName: string;
  /** Website address without a trailing slash; empty when not configured */
  webUrl: string;
  reference: string;
  customerName: string;
  services: string;
  technicianName: string | null;
  appointmentAt: Date;
  /** The full price */
  amountKes: number;
  /** The payment this message is about */
  paidKes: number;
  receiptNumber: string | null;
  reason?: string | null | undefined;
  /** False while the salon still has to approve the booking */
  approved: boolean;
  /** The technician changed but the time didn't, so "rescheduled" would confuse the client */
  technicianOnly?: boolean;
  /** How late the salon is running */
  delayMinutes?: number | undefined;
}

export const kes = (amount: number) => `KSh ${amount.toLocaleString("en-KE")}`;

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function bookingLink(m: MessageContext): string | null {
  return m.webUrl ? `${m.webUrl}/my-booking?ref=${encodeURIComponent(m.reference)}` : null;
}

function email(subject: string, m: MessageContext, lines: string[], closing: string): NotificationContent {
  const link = bookingLink(m);
  const details = [
    ["Reference", m.reference],
    ["Services", m.services],
    ["When", formatNairobi(m.appointmentAt)],
    ...(m.technicianName ? [["With", m.technicianName]] : []),
    ["Total", kes(m.amountKes)],
  ] as Array<[string, string]>;
  const text = [
    `Hi ${m.customerName},`, "", ...lines, "",
    ...details.map(([k, v]) => `${k}: ${v}`), "", closing, ...(link ? ["", `Your booking: ${link}`] : []), "", m.salonName,
  ].join("\n");
  const p = (value: string) => `<p style="margin:0 0 16px">${escapeHtml(value)}</p>`;
  const html =
    `<div style="font-family:Arial,sans-serif;color:#2b1d27;font-size:16px;line-height:1.5;max-width:560px">` +
    p(`Hi ${m.customerName},`) + lines.map(p).join("") +
    `<table style="border-collapse:collapse;margin:0 0 16px">` +
    details.map(([k, v]) =>
      `<tr><td style="padding:6px 16px 6px 0;color:#6b5a65">${escapeHtml(k)}</td><td style="padding:6px 0"><strong>${escapeHtml(v)}</strong></td></tr>`,
    ).join("") + `</table>` + p(closing) +
    (link ? `<p style="margin:0 0 16px"><a href="${escapeHtml(link)}" style="color:#7a4465">View, change or cancel your booking</a></p>` : "") +
    p(m.salonName) + `</div>`;
  return { subject, text, html };
}

/** Emails to the client, on top of the SMS. */
export const CLIENT_EMAILS: Partial<Record<BookingEvent, (m: MessageContext) => NotificationContent>> = {
  BOOKING_CREATED: (m) => email(`We've received your booking ${m.reference}`, m,
    ["We've received your booking request. Your time is held while the salon checks it."],
    "We'll text you as soon as it is approved."),
  BOOKING_CONFIRMED: (m) => email(`Your booking is confirmed: ${formatNairobi(m.appointmentAt)}`, m,
    ["Your booking is confirmed. We look forward to seeing you."],
    "Need to change something? Use the link below."),
  BOOKING_CANCELLED: (m) => email(`Your booking ${m.reference} is cancelled`, m,
    ["This booking has been cancelled.", ...(m.reason ? [`Reason: ${m.reason}`] : [])],
    "You're welcome to book another time on our website."),
  BOOKING_RESCHEDULED: (m) => m.technicianOnly
    ? email(`Your technician is now ${m.technicianName}`, m,
      ["Your technician has changed. The day and time stay the same."],
      "If this doesn't suit you, use the link below.")
    : email(`Your booking is rescheduled to ${formatNairobi(m.appointmentAt)}`, m,
      ["Your booking has a new time. The old time no longer applies."],
      "If this doesn't suit you, use the link below."),
  DEPOSIT_RECEIVED: (m) => email(`We've received your booking ${m.reference}`, m,
    [`We've received your deposit of ${kes(m.paidKes)}${m.receiptNumber ? `. M-Pesa receipt ${m.receiptNumber}` : ""}. Your time is held while the salon checks it.`],
    "We'll text you as soon as it is approved."),
  PAYMENT_RECEIVED: (m) => email(`Payment received: ${kes(m.paidKes)}`, m,
    [`We've received your payment of ${kes(m.paidKes)}${m.receiptNumber ? `. M-Pesa receipt ${m.receiptNumber}` : ""}.`],
    "Thank you."),
};

/** Push notifications to staff. */
export const STAFF_ALERTS: Partial<Record<BookingEvent, (m: MessageContext) => NotificationContent>> = {
  BOOKING_CREATED: (m) => ({ subject: "New booking to approve", text: `${m.customerName}, ${m.services}, ${formatNairobi(m.appointmentAt)}` }),
  BOOKING_CONFIRMED: (m) => ({ subject: "Booking confirmed", text: `${m.customerName}, ${m.services}, ${formatNairobi(m.appointmentAt)}` }),
  BOOKING_CANCELLED: (m) => ({ subject: "Booking cancelled", text: `${m.customerName}, ${formatNairobi(m.appointmentAt)}. The time is free again.` }),
  BOOKING_RESCHEDULED: (m) => m.technicianOnly
    ? { subject: "Technician changed", text: `${m.customerName} is now with ${m.technicianName}, ${formatNairobi(m.appointmentAt)}` }
    : { subject: "Booking rescheduled", text: `${m.customerName} is now on ${formatNairobi(m.appointmentAt)}` },
  DEPOSIT_RECEIVED: (m) => ({ subject: "New booking to approve", text: `${m.customerName}, ${m.services}, ${formatNairobi(m.appointmentAt)}. Deposit paid.` }),
  APPROVAL_WAITING: (m) => ({ subject: "Paid booking still waiting", text: `${m.customerName}, ${formatNairobi(m.appointmentAt)}. Approve it or call the client.` }),
  REFUND_DUE: (m) => ({ subject: "Refund due", text: `${kes(m.paidKes)} to ${m.customerName} for ${m.reference}` }),
  PAYMENT_RECEIVED: (m) => ({ subject: "Payment received", text: `${kes(m.paidKes)} from ${m.customerName} for ${m.reference}` }),
  PAYMENT_REVIEW: (m) => ({ subject: "Payment needs review", text: `${m.customerName}, ${m.reference}: ${m.reason ?? "something doesn't match"}` }),
};

/** Push notification to a technician whose booking was given to someone else. */
export const reassignedAlert = (m: MessageContext, oldTime: Date): NotificationContent => ({
  subject: "Booking moved to someone else",
  text: `${m.customerName}, ${m.services}, ${formatNairobi(oldTime)} is no longer yours.`,
});

/** One SMS is 160 plain characters. Longer ones are billed as two. */
export const SMS_LENGTH = 160;

/** Starts with the salon's name, and ends with the booking link if it fits, or else the reference. */
function sms(m: MessageContext, message: string, linkLabel: string): string {
  const link = bookingLink(m);
  const start = `${m.salonName}: ${message}`;
  const withLink = link ? `${start} ${linkLabel}: ${link}` : `${start} Reference ${m.reference}.`;
  const text = withLink.length <= SMS_LENGTH ? withLink : `${start} Reference ${m.reference}.`;
  // Anything outside plain ASCII cuts the limit to 70 characters.
  return text.replace(/[^\x20-\x7E]/g, "").slice(0, SMS_LENGTH);
}

/** To a walk-in who is waiting. They have no booking to link to. */
export const turnSms = (salonName: string): string =>
  `${salonName}: it's your turn. Please come to the front desk.`.replace(/[^\x20-\x7E]/g, "").slice(0, SMS_LENGTH);

const CHANGE = "View, change or cancel";

export const reminderSms = (m: MessageContext): string =>
  sms(m, `reminder of your appointment, ${formatNairobi(m.appointmentAt)}.`, CHANGE);

/**
 * SMS to the client. A new request is shown on screen, and M-Pesa texts its own
 * receipt for a final payment, so neither is repeated here. Reasons are typed freely by staff and
 * may be private, so they stay out.
 */
export const CLIENT_SMS: Partial<Record<BookingEvent, (m: MessageContext) => string>> = {
  DEPOSIT_RECEIVED: (m) => sms(m, `deposit received for ${formatNairobi(m.appointmentAt)}. We'll text you once it's approved.`, CHANGE),
  BOOKING_DELAYED: (m) => sms(m, `sorry, we're running about ${m.delayMinutes} minutes late for your ${formatNairobi(m.appointmentAt)} visit.`, "Details"),
  BOOKING_CONFIRMED: (m) => sms(m, `your booking is confirmed for ${formatNairobi(m.appointmentAt)}.`, CHANGE),
  BOOKING_CANCELLED: (m) => sms(m, `your booking for ${formatNairobi(m.appointmentAt)} is cancelled.`, "Details"),
  BOOKING_RESCHEDULED: (m) => {
    const when = formatNairobi(m.appointmentAt);
    const change = m.technicianOnly ? `your technician is now ${m.technicianName}, for ${when}.` : `your booking is rescheduled to ${when}.`;
    return sms(m, `${change}${m.approved ? "" : " We'll text you once it's approved."}`, CHANGE);
  },
};
