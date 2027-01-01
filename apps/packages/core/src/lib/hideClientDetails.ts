// Booking and payment IDs are matched first and kept, so digits inside one are never taken for a phone number.
const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PHONE = "(?<!\\d)(?:\\+?254|0) ?[17]\\d{2} ?\\d{3} ?\\d{3}(?!\\d)";
const EMAIL = "[a-z0-9._%+-]+@(?:[a-z0-9-]+\\.)+[a-z]{2,}";
const DETAILS = new RegExp(`(${ID})|(${PHONE})|${EMAIL}`, "gi");

// 17 digits of date and time, then 9 more that may be the client's number
const CHECKOUT_ID = /(ws_CO_\d{17})\d{9}(?!\d)/g;

/**
 * Hides phone numbers and email addresses in a log line. It can't recognise names or notes,
 * so it is only a safety net: never log client details in the first place.
 */
export function hideClientDetails(line: string): string {
  return line
    .replace(CHECKOUT_ID, "$1[hidden]")
    .replace(DETAILS, (_match, id?: string, phone?: string) => id ?? (phone ? "[phone hidden]" : "[email hidden]"));
}
