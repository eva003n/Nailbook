/** Booking on the website, with and without a deposit. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import type { PublicBooking } from "@/lib/schemas";
import { BookPage } from "./BookPage";
import { depositFor, depositState } from "./deposit";
import { questions } from "./siteContent";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn(), post: vi.fn() } }));

const ID = "123e4567-e89b-42d3-a456-426614174000";
const AT = "2099-01-15T08:00:00.000Z";
const rules = (depositsEnabled: boolean) => ({
  depositsEnabled, depositPercent: 50, holdMinutes: 15, freeCancelHours: 24, minimumNoticeMinutes: 120, maxAdvanceDays: 30,
  version: "50-15-24", text: depositsEnabled ? ["You pay a 50% deposit by M-Pesa to book."] : [],
});
const deposit = (over: object = {}) => ({
  amountKes: 751, isPaid: false, isKept: false, payBy: new Date(Date.now() + 14 * 60_000).toISOString(), hasExpired: false, freeCancelUntil: null, lostIfCancelled: false, ...over,
});
const booking = (over: object = {}): PublicBooking => ({
  reference: "NB-1", status: "PENDING", paymentStatus: "PENDING", paymentMessage: null, promptOpen: true, receiptNumber: null, appointmentAt: AT,
  durationMinutes: 75, priceKes: 1501, services: [{ name: "Gel Polish" }], technicianName: "Aisha", hasEmail: false, canPay: false, canChange: true,
  canReschedule: true, amountDueKes: 751, deposit: deposit(), refund: null, ...over,
});

let live: PublicBooking;
/** The rules as the salon has them now, when they changed after the page opened. */
let rulesNow: ReturnType<typeof rules> | undefined;
function serve(depositsEnabled: boolean) {
  vi.mocked(api.get).mockImplementation((url: string) => {
    const slot = { time: "11:00", available: true, appointmentAt: AT, technicianIds: ["t1"] };
    const data =
      url === "/public/services" ? [{ id: ID, name: "Gel Polish", description: null, category: "MANICURE", priceKes: 1501, durationMinutes: 75 }]
      : url === "/public/technicians" ? [{ id: "t1", name: "Aisha", serviceIds: [ID] }]
      : url === "/public/booking-rules" ? rulesNow ?? rules(depositsEnabled)
      : url === "/public/slots/availability" ? {
          date: "2099-01-15", durationMinutes: 75, totalSlots: 2, availableSlots: 2,
          slots: [{ ...slot, suggested: true }, { ...slot, time: "15:00", appointmentAt: "2099-01-15T12:00:00.000Z" }],
        }
      : live;
    return Promise.resolve({ data: { data } });
  });
}

async function toReview(beforeReview?: () => void) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[`/book?service=${ID}`]}><BookPage /></MemoryRouter>
    </QueryClientProvider>,
  );
  const press = async (name: string | RegExp) => {
    const [button] = await screen.findAllByRole("button", { name });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button!);
  };
  await press("Choose technician");
  await press("Choose a time");
  expect(await screen.findByRole("group", { name: "Suggested times" })).toBeTruthy();
  expect(screen.getByRole("group", { name: "Afternoon" })).toBeTruthy();
  await press("11:00 AM");
  await press("Add your details");
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Jane" } });
  fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "0712 345 678" } });
  beforeReview?.();
  await press("Check booking");
  return press;
}

beforeEach(() => {
  vi.clearAllMocks();
  window.scrollTo = vi.fn();
  live = booking();
  rulesNow = undefined;
});

describe("booking with a deposit", () => {
  it("needs the rules accepted, sends their version and waits for the PIN", async () => {
    serve(true);
    vi.mocked(api.post).mockResolvedValue({ data: { data: booking() } });
    const press = await toReview();
    const payButton = () => screen.getAllByRole<HTMLButtonElement>("button", { name: /^Pay KSh\s751 with M-Pesa$/ })[0]!;
    fireEvent.click(await screen.findByLabelText(/may keep these details/));
    expect(payButton().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("I accept these rules"));
    await press(/^Pay KSh\s751 with M-Pesa$/);
    expect(await screen.findByRole("heading", { name: "Check your phone" })).toBeTruthy();
    expect(vi.mocked(api.post).mock.calls[0]).toMatchObject(["/public/bookings", { acceptedRules: "50-15-24", phone: "254712345678" }]);
    expect(screen.getByRole("timer").textContent).toMatch(/^1[34]:\d\d$/);
  });

  it("lets the client try again after cancelling the prompt", async () => {
    serve(true);
    live = booking({ promptOpen: false, canPay: true, paymentStatus: "CANCELLED" });
    vi.mocked(api.post).mockResolvedValue({ data: { data: live } });
    const press = await toReview();
    fireEvent.click(await screen.findByLabelText(/may keep these details/));
    fireEvent.click(screen.getByLabelText("I accept these rules"));
    await press(/^Pay KSh/);
    expect(await screen.findByRole("heading", { name: "The payment was cancelled" })).toBeTruthy();
    await press("Try again");
    await waitFor(() => expect(vi.mocked(api.post).mock.calls[1]?.[0]).toBe("/public/bookings/NB-1/pay"));
  });
});

it("without deposits, books straight away and asks for nothing", async () => {
  serve(false);
  vi.mocked(api.post).mockResolvedValue({ data: { data: booking({ deposit: null, promptOpen: false, amountDueKes: 1501 }) } });
  const press = await toReview();
  expect(await screen.findByText("Nothing to pay now")).toBeTruthy();
  expect(screen.queryByLabelText("I accept these rules")).toBeNull();
  fireEvent.click(screen.getByLabelText(/may keep these details/));
  await press("Book this time");
  expect(await screen.findByRole("heading", { name: "Your time is kept" })).toBeTruthy();
  expect(vi.mocked(api.post).mock.calls[0]?.[1]).not.toHaveProperty("acceptedRules", expect.anything());
});

it("asks for no deposit when the salon turned it off while the client was choosing", async () => {
  serve(true);
  await toReview(() => { rulesNow = rules(false); });
  expect(await screen.findByText("Nothing to pay now")).toBeTruthy();
  expect(screen.queryByText("Deposit to book")).toBeNull();
  expect(screen.getAllByRole("button", { name: "Book this time" })[0]).toBeTruthy();
});

it("shows no deposit after booking when the salon didn't ask for one", async () => {
  serve(true);
  vi.mocked(api.post).mockResolvedValue({ data: { data: booking({ deposit: null, promptOpen: false, amountDueKes: 1501 }) } });
  const press = await toReview();
  fireEvent.click(await screen.findByLabelText(/may keep these details/));
  fireEvent.click(screen.getByLabelText("I accept these rules"));
  expect(screen.getByText("Deposit to book")).toBeTruthy();
  await press(/^Pay KSh/);
  expect(await screen.findByRole("heading", { name: "Your time is kept" })).toBeTruthy();
  expect(screen.queryByText("Deposit to book")).toBeNull();
});

it("asks again when the rules changed after the client accepted them", async () => {
  serve(true);
  await toReview();
  fireEvent.click(await screen.findByLabelText(/may keep these details/));
  const box = () => screen.getByLabelText<HTMLInputElement>("I accept these rules");
  fireEvent.click(box());
  expect(box().checked).toBe(true);
  rulesNow = { ...rules(true), depositPercent: 25, version: "25-15-24" };
  act(() => { document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); });
  const [pay] = await screen.findAllByRole<HTMLButtonElement>("button", { name: /^Pay KSh\s376 with M-Pesa$/ });
  expect(box().checked).toBe(false);
  expect(pay!.disabled).toBe(true);
});

describe("depositState", () => {
  it.each([
    ["none", { deposit: null }],
    ["sent", {}],
    ["paid", { deposit: deposit({ isPaid: true }), promptOpen: false }],
    ["failed", { promptOpen: false, canPay: true, paymentStatus: "FAILED" }],
    ["checking", { promptOpen: false, paymentStatus: "RECONCILING" }],
    ["checking", { promptOpen: false }],
    ["expired", { status: "CANCELLED", promptOpen: false, deposit: deposit({ hasExpired: true }) }],
    ["late", { status: "CANCELLED", promptOpen: false, paymentStatus: "IN_REVIEW" }],
  ])("%s", (state, over) => expect(depositState(booking(over))).toBe(state));

  it("rounds up like the API", () => expect(depositFor(1501, 50)).toBe(751));
});

it("the questions page promises only what the salon's rules say", () => {
  const words = (r: Parameters<typeof questions>[0]) => JSON.stringify(questions(r));
  expect(words(rules(true))).toContain("50% of the price");
  expect(words(rules(false))).not.toMatch(/deposit/i);
  expect(words(undefined)).not.toMatch(/deposit|Once the salon approves/i);
});
