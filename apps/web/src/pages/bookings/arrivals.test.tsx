/** "They're here", and asking a walk-in for an M-Pesa number. */
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppointmentRow } from "@/components/AppointmentRow";
import { api } from "@/lib/api";
import { isExpected, type BookedEntry } from "@/lib/day";
import { queryClient } from "@/lib/queryClient";
import { useAuthStore } from "@/store/auth.store";
import { BookingDetailPage } from "./BookingDetailPage";

vi.mock("@/components/NotificationBell", () => ({ default: () => null, NotificationBell: () => null }));

const ID = "123e4567-e89b-42d3-a456-426614174000";
const at = (clock: string) => new Date(`2027-01-14T${clock}:00+03:00`).toISOString();
const NOW = new Date(at("13:48"));

const booking = (over: object = {}) => ({
  id: ID, reference: "NB-1", status: "APPROVED", paymentStatus: "PENDING", source: "STAFF", appointmentAt: at("14:00"), arrivedAt: null,
  priceKes: 1000, durationMinutes: 60, notes: null, createdAt: at("08:00"),
  customer: { id: ID, name: "Grace Akinyi", phone: "254722555031", email: null },
  services: [{ service: { id: ID, name: "Gel" }, technician: { id: "t2", name: "Achieng" } }], ...over,
});
const walkIn = (over: object = {}) =>
  booking({
    source: "WALK_IN", appointmentAt: at("13:40"), arrivedAt: at("13:40"), customer: { id: null, name: "Faith", phone: null, email: null },
    statusHistory: [{ id: "h1", fromStatus: null, toStatus: "APPROVED", actorType: "STAFF", reason: null, createdAt: at("13:40") }], ...over,
  });

function open(data: object) {
  vi.spyOn(api, "get").mockResolvedValue({ data: { data } });
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/b/${ID}`]}><Routes><Route path="/b/:id" element={<BookingDetailPage />} /></Routes></MemoryRouter>
    </QueryClientProvider>,
  );
  return post;
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  queryClient.clear();
  useAuthStore.setState({ user: { id: ID, name: "Wanny", email: "w@example.com", role: "OWNER" }, status: "authenticated", isAuthenticated: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("when staff are asked to note that a client came", () => {
  const visit = { status: "APPROVED" as const, arrivedAt: null, limited: false, startsAt: at("14:00") };
  it.each([
    ["31 minutes before", visit, at("13:29"), false],
    ["30 minutes before", visit, at("13:30"), true],
    ["late", visit, at("14:40"), true],
    ["the next day", visit, "2027-01-15T08:00:00.000Z", false],
    ["already here", { ...visit, arrivedAt: at("13:50") }, at("13:55"), false],
    ["not approved yet", { ...visit, status: "PENDING" as const }, at("13:55"), false],
    ["a colleague's client", { ...visit, limited: true }, at("13:55"), false],
  ])("%s", (_when, input, now, expected) => {
    expect(isExpected(input, new Date(now))).toBe(expected);
  });
});

describe("a day's list", () => {
  const entry = (over: object = {}): BookedEntry => ({
    id: "e1", kind: "BOOKING", startsAt: at("14:00"), endsAt: at("15:00"), busyUntil: at("15:15"), note: null,
    booking: {
      id: ID, reference: "NB-1", status: "APPROVED", paymentStatus: "PENDING", priceKes: 1000, notes: null, depositPaid: false, awaitingDeposit: false,
      limited: false, arrivedAt: null, customer: { id: ID, name: "Grace", phone: null }, services: [], ...over,
    },
  });
  const row = (e: BookedEntry) =>
    render(<QueryClientProvider client={queryClient}><MemoryRouter><ul><AppointmentRow entry={e} details="Gel" now={NOW} /></ul></MemoryRouter></QueryClientProvider>);

  it("has the button until they come, then says Here", () => {
    row(entry()).unmount();
    row(entry());
    expect(screen.getByText("Confirmed")).toBeTruthy();
    // Beside the link, not inside it.
    expect(within(screen.getByRole("link")).queryByRole("button")).toBeNull();
    expect(screen.getByRole("button", { name: "They're here: Grace" })).toBeTruthy();
  });

  it("says Here once they came", () => {
    row(entry({ arrivedAt: at("13:45") }));
    expect(screen.getByText("Here")).toBeTruthy();
    expect(screen.queryByText("Confirmed")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("the booking page", () => {
  it("notes that a client came", async () => {
    const post = open(booking());
    await userEvent.click(await screen.findByRole("button", { name: /^They're here/ }));
    expect(post).toHaveBeenCalledWith(`/bookings/${ID}/arrived`, {});
  });

  it("shows since when they are here, and no longer offers a no-show", async () => {
    open(booking({ appointmentAt: at("13:00"), arrivedAt: at("12:52") }));
    expect(await screen.findByText("Here since 12:52 PM")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mark as completed" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Client didn't come" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Running late" })).toBeNull();
  });

  it.each([["13:19", false], ["13:18", true]])("a visit from %s can be a no-show: %s", async (start, can) => {
    open(booking({ appointmentAt: at(start) }));
    await screen.findByRole("button", { name: "Mark as completed" });
    expect(screen.queryByRole("button", { name: "Client didn't come" }) !== null).toBe(can);
  });

  it("asks a walk-in without a number where to send the prompt", async () => {
    const post = open(walkIn());
    expect(await screen.findByText("Walk-in, no phone number")).toBeTruthy();
    expect(screen.getByText("Walked in")).toBeTruthy();
    expect(screen.queryByText("Approved")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Send M-Pesa prompt" }));
    const sheet = within(screen.getByRole("dialog", { name: "Which number should get the prompt?" }));
    const send = sheet.getByRole("button", { name: "Send M-Pesa prompt" }) as HTMLButtonElement;
    await userEvent.type(sheet.getByLabelText("M-Pesa number"), "071122");
    expect(send.disabled).toBe(true);
    await userEvent.type(sheet.getByLabelText("M-Pesa number"), "2333");
    await userEvent.click(send);
    expect(post).toHaveBeenCalledWith("/payments/stk-push", { bookingId: ID, phoneNumber: "254711222333" }, expect.anything());
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Which number should get the prompt?" })).toBeNull());
  });
});
