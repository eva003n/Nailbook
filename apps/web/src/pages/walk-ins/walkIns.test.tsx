/** The walk-in screens: who can start, the waiting list, and booked clients who are late. */
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { chairsNow, inChair, lateClients } from "@/lib/day";
import { queryClient } from "@/lib/queryClient";
import { CalendarDaySchema } from "@/lib/schemas";
import { useAuthStore } from "@/store/auth.store";
import { WalkInsPage } from "./WalkInsPage";

vi.mock("@/components/NotificationBell", () => ({ default: () => null, NotificationBell: () => null }));

const id = (n: number) => `123e4567-e89b-42d3-a456-42661417400${n}`;
/** 11:00 in Nairobi */
const NOW = new Date("2027-01-14T08:00:00.000Z");
const at = (clock: string) => new Date(`2027-01-14T${clock}:00+03:00`).toISOString();

const service = (n: number, name: string, category = "MANICURE") => ({
  id: id(n), name, description: null, category, durationMinutes: 60, priceKes: 1000, isActive: true, sortOrder: n,
});
const services = [service(1, "Plain Full Manicure"), service(2, "Gel Polish"), service(3, "Gel removal", "REMOVAL")];

const technician = (name: string, over: object = {}) => ({
  id: name, name, start: at("11:00"), canStartNow: true, until: { at: at("12:30"), closes: false },
  gap: { from: at("11:00"), until: at("12:30"), closes: false }, ahead: null, closes: at("18:00"), ...over,
});
const njeri = technician("Njeri", { start: at("13:00"), canStartNow: false, until: { at: at("15:00"), closes: false }, gap: { from: at("13:00"), until: at("15:00"), closes: false } });
const options = (technicians: object[], suggestedId: string | null, waiting = 0) => ({
  minutes: 60, priceKes: 1000, cleanUpMinutes: 15, waiting, isOpen: true, suggestedId, technicians,
});
const person = (over: object = {}) => ({
  id: id(5), name: "Peris", cameAt: at("10:20"), calledAt: null, services: [{ id: id(1), name: "Plain Pedicure" }], priceKes: 1000,
  hasPhone: false, sms: null, turn: { technicianId: "Achieng", technicianName: "Achieng", start: at("12:00"), isNow: false, freeUntil: null }, ...over,
});

const visit = (start: string, end: string, over: object = {}) => ({
  id: "e1", kind: "BOOKING", startsAt: at(start), endsAt: at(end), busyUntil: at(end), note: null,
  booking: {
    id: id(7), reference: "NB-1", status: "APPROVED", paymentStatus: "PENDING", priceKes: 4000, notes: null, arrivedAt: null,
    customer: { id: id(8), name: "Grace Akinyi", phone: "254722555031" }, services: [{ name: "Overlay", category: "ENHANCEMENTS" }], ...over,
  },
});
const calendar = (entries: object[] = []) => ({
  date: "2027-01-14", salon: { isOpen: true, openTime: "08:00", closeTime: "18:00" },
  technicians: [{ id: "Achieng", name: "Achieng", userId: null, hours: { startTime: "08:00", endTime: "18:00", breakStart: null, breakEnd: null }, entries }],
});

let waiting: object[];
let entries: object[];
let offer: object;
const post = vi.fn();

function open(path = "/admin/walk-ins") {
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}><WalkInsPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}
const button = (name: string | RegExp) => screen.findByRole("button", { name });
const isOff = async (name: string | RegExp) => ((await button(name)) as HTMLButtonElement).disabled;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  queryClient.clear();
  waiting = [];
  entries = [];
  offer = options([technician("Zawadi"), njeri], "Zawadi");
  useAuthStore.setState({ user: { id: id(0), name: "Wanny", email: "w@example.com", role: "OWNER" }, status: "authenticated", isAuthenticated: true });
  post.mockReset().mockImplementation((url: string) => Promise.resolve({ data: { data: url === "/walk-ins/options" ? offer : { id: id(9) } } }));
  vi.spyOn(api, "post").mockImplementation(post);
  vi.spyOn(api, "get").mockImplementation((url: string) => {
    if (url === "/services") return Promise.resolve({ data: { data: services } });
    if (url === "/walk-ins") return Promise.resolve({ data: { data: { counts: { came: 5, served: 2, waiting: waiting.length, left: 1 }, waiting } } });
    if (url === "/calendar") return Promise.resolve({ data: { data: calendar(entries) } });
    if (url.startsWith("/walk-ins/if-freed")) {
      return Promise.resolve({ data: { data: { free: { until: at("18:00"), closes: true }, next: { id: id(5), name: "Halima", services: ["Plain Full Manicure"], doneAt: at("12:35") } } } });
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  // Data loading stays paused after the offline test until it hears this.
  window.dispatchEvent(new Event("online"));
});

describe("adding a walk-in", () => {
  it("starts with the suggested technician, without a name or number", async () => {
    open();
    expect(await isOff("They didn't stay")).toBe(true);
    await userEvent.click(await button(/Plain Full Manicure/));
    expect(await screen.findByText(/Done by 12:00 PM, and ready for the 12:30 PM booking/)).toBeTruthy();
    await userEvent.click(await button("Start now with Zawadi"));
    expect(post).toHaveBeenCalledWith("/walk-ins/start", { serviceIds: [id(1)], save: false, technicianId: "Zawadi" });
  });

  it("gives the wait and only offers the waiting list when nobody is free", async () => {
    offer = options([njeri, technician("Zawadi", { start: null, canStartNow: false, until: null, gap: { from: at("11:15"), until: at("12:30"), closes: false } })], "Njeri", 1);
    waiting = [person()];
    open();
    await userEvent.click(await button(/Gel Polish/));
    expect(await screen.findByText("Nobody is free right now.")).toBeTruthy();
    expect(screen.getByText(/Njeri can start them at 1:00 PM, in about 2 hours\. Peris is ahead/)).toBeTruthy();
    expect(screen.getByText("Free 11:15 AM to 12:30 PM, too short. Finishes at 6:00 PM")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Start now/ })).toBeNull();
    await userEvent.type(screen.getByLabelText("Name, if they offer it"), "Esther");
    await userEvent.click(await button("Add to the waiting list"));
    expect(post).toHaveBeenCalledWith("/walk-ins", { serviceIds: [id(2)], name: "Esther", save: false });
  });

  it("asks why when someone else takes them", async () => {
    open();
    await userEvent.click(await button(/Plain Full Manicure/));
    await userEvent.click(await button("Choose Njeri, 1:00 PM"));
    const sheet = within(screen.getByRole("dialog"));
    await userEvent.click(sheet.getByLabelText("Zawadi can't do it"));
    await userEvent.click(sheet.getByRole("button", { name: "Choose Njeri" }));
    expect(screen.queryByRole("button", { name: /Start now/ })).toBeNull();
    await userEvent.click(await button("Add to the waiting list"));
    expect(post).toHaveBeenCalledWith("/walk-ins", { serviceIds: [id(1)], save: false, technicianId: "Njeri", why: "COULD_NOT" });
  });

  it("adds a removal first when there is an old set", async () => {
    open();
    await userEvent.click(await button(/Gel Polish/));
    await userEvent.click(screen.getByLabelText("Yes"));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/walk-ins/options", { serviceIds: [id(3), id(2)] }));
  });

  it("saves them as a client only with a name, a number and their agreement", async () => {
    open();
    await userEvent.click(await button(/Plain Full Manicure/));
    const agree = screen.getByLabelText(/They agree to be saved/) as HTMLInputElement;
    expect(agree.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText("Name, if they offer it"), "Faith");
    await userEvent.type(screen.getByLabelText("Phone (optional)"), "0711");
    expect(await isOff("Start now with Zawadi")).toBe(true);
    await userEvent.type(screen.getByLabelText("Phone (optional)"), "222333");
    await userEvent.click(agree);
    await userEvent.click(await button("Start now with Zawadi"));
    expect(post).toHaveBeenCalledWith("/walk-ins/start", { serviceIds: [id(1)], name: "Faith", phone: "254711222333", save: true, technicianId: "Zawadi" });
  });

  it("counts someone who didn't stay", async () => {
    open();
    await userEvent.click(await button(/Plain Full Manicure/));
    await userEvent.click(await button("They didn't stay"));
    await userEvent.click(await button("Count them"));
    expect(post).toHaveBeenCalledWith("/walk-ins/did-not-stay", { serviceIds: [id(1)], reason: "TOO_LONG" });
  });

  it("switches every action off without a connection", async () => {
    open();
    await userEvent.click(await button(/Plain Full Manicure/));
    await button("Start now with Zawadi");
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));
    await waitFor(async () => expect(await isOff("Start now with Zawadi")).toBe(true));
    expect(await isOff("Add to the waiting list")).toBe(true);
    expect(await isOff("They didn't stay")).toBe(true);
  });
});

describe("the waiting list", () => {
  const turn = { technicianId: "Achieng", technicianName: "Achieng", start: at("10:48"), isNow: true, freeUntil: { at: at("14:00"), closes: false } };

  it("shows whose turn it is, and suggests marking them as left after 10 minutes", async () => {
    waiting = [person({ calledAt: at("10:48"), turn, hasPhone: true }), person({ id: id(6), name: null })];
    open("/admin/walk-ins?tab=waiting");
    expect(await screen.findByText("1. It's Peris's turn")).toBeTruthy();
    expect(screen.getByText(/No start after 12 minutes/)).toBeTruthy();
    expect(screen.getByText("2. No name given")).toBeTruthy();
    await userEvent.click(await button("Send SMS"));
    expect(post).toHaveBeenCalledWith(`/walk-ins/${id(5)}/sms`, {});
    await userEvent.click(await button("They left"));
    expect(screen.getByText(/Called at 10:48 AM, 12 minutes ago\. Achieng is free/)).toBeTruthy();
    expect(post).not.toHaveBeenCalledWith(`/walk-ins/${id(5)}/left`, expect.anything());
    await userEvent.click(await button("Mark as left"));
    expect(post).toHaveBeenCalledWith(`/walk-ins/${id(5)}/left`, { reason: "NO_ANSWER" });
  });

  it("starts the next person", async () => {
    waiting = [person({ calledAt: at("10:58"), turn })];
    open("/admin/walk-ins?tab=waiting");
    expect(screen.queryByRole("button", { name: "Send SMS" })).toBeNull();
    await userEvent.click(await button("Start with Achieng"));
    expect(post).toHaveBeenCalledWith(`/walk-ins/${id(5)}/start`, {});
  });
});

describe("a booked client who is late", () => {
  const day = (list: object[]) => CalendarDaySchema.parse(calendar(list));

  it("counts as late from 15 minutes, until they come", () => {
    expect(lateClients(day([visit("10:46", "12:00")]), NOW)).toHaveLength(0);
    const late = day([visit("10:45", "12:00")]);
    expect(lateClients(late, NOW)[0]?.minutes).toBe(15);
    // Their chair is kept, but they aren't in it.
    expect(inChair(late.technicians[0]!, NOW)).toBeUndefined();
    expect(chairsNow(late, NOW)).toEqual({ free: 0, total: 1 });
    const here = day([visit("10:45", "12:00", { arrivedAt: at("10:59") })]);
    expect(lateClients(here, NOW)).toHaveLength(0);
    expect(inChair(here.technicians[0]!, NOW)).toBeDefined();
  });

  it("a walk-in in the chair is never late, and keeps the chair busy", () => {
    const walkIn = { ...visit("10:30", "12:00", { arrivedAt: at("10:30"), customer: { id: null, name: "Walk-in", phone: null } }), kind: "WALK_IN" };
    const busy = day([walkIn]);
    expect(lateClients(busy, NOW)).toHaveLength(0);
    expect(inChair(busy.technicians[0]!, NOW)?.booking.customer.name).toBe("Walk-in");
    expect(chairsNow(busy, NOW)).toEqual({ free: 0, total: 1 });
  });

  it("can be called or marked as here, but not as a no-show before 30 minutes", async () => {
    entries = [visit("10:43", "12:00")];
    open("/admin/walk-ins?tab=waiting");
    expect(await screen.findByText("Grace is 17 minutes late for Achieng.")).toBeTruthy();
    expect(screen.getByText(/kept until at least 11:13 AM/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Call Grace" }).getAttribute("href")).toBe("tel:+254722555031");
    expect(screen.queryByRole("button", { name: "Mark a no-show" })).toBeNull();
    await userEvent.click(await button(/^They're here/));
    expect(post).toHaveBeenCalledWith(`/bookings/${id(7)}/arrived`, {});
  });

  it("shows what a no-show frees before staff decide", async () => {
    entries = [visit("10:28", "12:00")];
    open("/admin/walk-ins?tab=waiting");
    await userEvent.click(await button("Mark a no-show"));
    const sheet = within(screen.getByRole("dialog"));
    expect(await sheet.findByText("free until closing")).toBeTruthy();
    expect(sheet.getByText("Halima")).toBeTruthy();
    await userEvent.click(sheet.getByRole("button", { name: "Mark as a no-show" }));
    expect(post).toHaveBeenCalledWith(`/bookings/${id(7)}/no-show`, {});
  });

  it("a technician sees a colleague's late client without actions", async () => {
    entries = [visit("10:28", "12:00", { limited: true, customer: { id: null, name: "Grace", phone: null } })];
    open("/admin/walk-ins?tab=waiting");
    expect(await screen.findByText(/Achieng or the front desk can call them/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^They're here/ })).toBeNull();
  });
});
