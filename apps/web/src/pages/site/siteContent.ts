/**
 * Words and photos for the public website.
 * Photos are from Unsplash (Unsplash License, free for commercial use).
 * Values in [brackets] are for the salon to fill in. Change them here only.
 */
import { FALLBACK_CATEGORY_META, SERVICE_CATEGORY_META } from "@/lib/serviceCategory";
import type { PublicBookingRules, PublicService, ServiceCategory } from "@/lib/schemas";

export const SALON = {
  name: "Nailbook",
  address: "Kenya 00100",
  area: "Gitanga road right next to valley arcadeat salon liwa, Moi, Nairobi Area",
  phone: "0700XXXXXX",
  hours: "Monday to Saturday, 7:00 AM to 7:00 PM",
  hoursLines: ["Monday to Saturday", "7:00 AM to 7:00 PM", "Sunday closed"],
} as const;

export interface SitePhoto {
  src: string;
  alt: string;
  /** Keeps the subject in frame when the photo is cropped */
  position?: string;
}

const photo = (file: string, alt: string, position?: string): SitePhoto => ({ src: `/images/site/${file}.jpg`, alt, position });

export const PHOTOS = {
  hero: photo("hero-red-nail-art", "Woman with long red nail art framing her face", "center 30%"),
  technician: photo("technician-at-work", "Nail technician shaping a client's gel nails"),
  polishWall: photo("gallery-polish-wall", "Wall of gel polish colours on gold shelves"),
};

const CATEGORY_CONTENT: Partial<Record<string, { blurb: string; photo: SitePhoto }>> = {
  MANICURE: { blurb: "Plain, gel polish, or both together.", photo: photo("manicure-nude-gel", "Hand with a glossy nude gel manicure") },
  PEDICURE: { blurb: "Soak, scrub and tidy, finished your way.", photo: photo("pedicure-treatment", "Technician in pink gloves giving a pedicure") },
  ENHANCEMENTS: { blurb: "Overlays, ombre and refills.", photo: photo("enhancements-ombre", "Square overlay nails with blue ombre tips", "center 45%") },
  REMOVAL: { blurb: "Soak-off that protects your natural nail.", photo: photo("removal-tools", "Nail scissors, file and cuticle sticks on a towel") },
};

const ORDER = ["MANICURE", "PEDICURE", "ENHANCEMENTS", "REMOVAL"];

export interface ServiceGroup {
  category: string;
  label: string;
  color: string;
  blurb: string;
  photo: SitePhoto;
  services: PublicService[];
}

/** Services under their group, in the order the website shows them. */
export function groupServices(services: PublicService[]): ServiceGroup[] {
  const rank = (c: string) => (ORDER.includes(c) ? ORDER.indexOf(c) : ORDER.length);
  return [...new Set(services.map((s) => s.category))]
    .sort((a, b) => rank(a) - rank(b))
    .map((category) => {
      const meta = category in SERVICE_CATEGORY_META ? SERVICE_CATEGORY_META[category as ServiceCategory] : FALLBACK_CATEGORY_META;
      const extra = CATEGORY_CONTENT[category];
      return {
        category,
        label: meta.label,
        color: meta.color,
        blurb: extra?.blurb ?? "",
        photo: extra?.photo ?? PHOTOS.technician,
        services: services.filter((s) => s.category === category),
      };
    });
}

type Rules = PublicBookingRules | undefined;

const untilHours = (hours: number) => (hours === 1 ? "1 hour" : `${hours} hours`);

/**
 * The words below follow the salon's own rules, so the website never promises
 * something Settings has changed. While the rules aren't known, anything about
 * paying or cancelling is left out.
 */
export function bookingSteps(rules: Rules) {
  const pick = [
    { title: "Pick what you want", text: "Choose services, then a technician. “Anyone available” gives you the most times." },
    { title: "Pick a time", text: "You only see times that are truly free. Once you book, nobody else can take yours." },
  ];
  if (!rules) return pick;
  if (!rules.depositsEnabled) {
    return [
      ...pick,
      { title: "We approve it", text: "You get your reference straight away. The salon then checks and approves your booking." },
      { title: "Pay your way", text: "Pay with M-Pesa after it's approved, or at the salon. We text you a reminder the day before." },
    ];
  }
  return [
    ...pick,
    { title: "Pay the deposit", text: `Approve the M-Pesa prompt within ${rules.holdMinutes} minutes. The balance is paid at the salon.` },
    { title: "We approve it", text: "You get your reference straight away, and an SMS reminder the day before." },
  ];
}

export function bookingRules(rules: Rules) {
  const late = { label: "Running late", text: "Call us. We wait 15 minutes" };
  if (!rules) return [late];
  if (!rules.depositsEnabled) {
    return [
      { label: "Paying", text: "M-Pesa after approval, or at the salon" },
      { label: "Change or cancel", text: "On My booking, any time before it starts" },
      late,
      { label: "If we cancel", text: "Full refund of anything you paid" },
    ];
  }
  return [
    { label: "Deposit", text: `${rules.depositPercent}% of the price, taken off your bill` },
    { label: "Change or cancel free", text: `Up to ${untilHours(rules.freeCancelHours)} before` },
    { label: "Late or missed", text: "The salon keeps the deposit" },
    late,
    { label: "If we cancel", text: "Full refund" },
  ];
}

export function questions(rules: Rules) {
  const prompt = "Check that your phone is unlocked and has signal, wait a minute, then tap";
  const till = { q: "Do I need a till number?", a: "No. The prompt comes to your phone and you only enter your M-Pesa PIN." };
  const deposits = rules?.depositsEnabled;
  return [
    {
      title: "Booking",
      items: [
        {
          q: "Is my booking confirmed straight away?",
          a: deposits
            ? "Your time is kept as soon as the deposit is paid. The salon then checks and approves it."
            : "Your time is kept as soon as you book. The salon then checks and approves it.",
        },
        { q: "Can I book more than one service?", a: "Yes, up to five. We add up the time and only show start times long enough for all of them." },
        { q: "Do you take walk-ins?", a: "Yes, if a technician is free. Booking is the only way to be sure of a time." },
      ].slice(rules ? 0 : 1),
    },
    ...(!rules
      ? []
      : deposits
        ? [{
            title: "Deposit and M-Pesa",
            items: [
              { q: "Why do you ask for a deposit?", a: `It keeps the time only for you. It is ${rules.depositPercent}% of the price and comes off your bill.` },
              { q: "I didn't get the M-Pesa prompt", a: `${prompt} Try again. Your time is kept for ${rules.holdMinutes} minutes.` },
              { q: `What if I pay after the ${rules.holdMinutes} minutes?`, a: "We'll have your money on record. If your time is still free, you keep it. If not, the salon contacts you to pick a new time or refund you." },
              till,
            ],
          }]
        : [{
            title: "Paying with M-Pesa",
            items: [
              { q: "When do I pay?", a: "Once the salon approves your booking, open My booking and tap Pay. You can also pay at the salon." },
              { q: "I didn't get the M-Pesa prompt", a: `${prompt} Pay again. Your booking stays as it is.` },
              till,
            ],
          }]),
    {
      title: "Changes",
      items: [
        {
          q: "How do I reschedule or cancel?",
          a: `Open My booking, or tap the link in your SMS.${deposits ? ` It's free up to ${untilHours(rules.freeCancelHours)} before. After that, call the salon to reschedule. If you cancel late, the salon keeps the deposit.` : ""}`,
        },
        { q: "What if I'm late?", a: "Call us. We wait 15 minutes. After that we may not have time for your full service." },
      ],
    },
    {
      title: "Your details",
      items: [
        { q: "What do you do with my phone number?", a: "We use it for this booking: SMS updates and reminders, calls about changes and the M-Pesa prompt. We never sell it." },
        { q: "Can you delete my details?", a: "Yes. Call the salon and ask. We keep only the payment records the law asks for." },
      ],
    },
  ];
}
