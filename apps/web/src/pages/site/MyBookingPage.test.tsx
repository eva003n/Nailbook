import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { MyBookingPage } from "./MyBookingPage";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn(), post: vi.fn() } }));

const booking = {
  reference: "WN-1",
  status: "APPROVED",
  paymentStatus: "PENDING",
  appointmentAt: "2027-01-15T08:00:00.000Z",
  durationMinutes: 120,
  priceKes: 2000,
  services: [{ name: "Gel Polish", priceKes: 2000, durationMinutes: 120 }],
  technicianName: "Aisha",
  receiptNumber: null,
  hasEmail: false,
  canPay: true,
  canChange: true,
  canReschedule: true,
  amountDueKes: 2000,
  deposit: null,
  refund: null,
  promptOpen: false,
  paymentMessage: null,
};

// The test browser has no dialogs of its own.
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false; };

function open() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/my-booking?ref=wn-1"]}><MyBookingPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("MyBookingPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("explains a wrong phone number beside the field and doesn't look anything up", async () => {
    open();
    fireEvent.change(screen.getByLabelText("Phone number you booked with"), { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: "Open my booking" }));
    expect(await screen.findByText(/Enter a Kenyan mobile number/)).toBeTruthy();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("opens the booking with the phone in the form the API expects", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: booking } });
    open();
    fireEvent.change(screen.getByLabelText("Phone number you booked with"), { target: { value: "0712 345 678" } });
    fireEvent.click(screen.getByRole("button", { name: "Open my booking" }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/public/bookings/WN-1", { params: { phone: "254712345678" } }));
    expect(await screen.findByText("Fri 15 Jan, 11:00 AM")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Pay KSh\s2,000 with M-Pesa$/ })).toBeTruthy();
  });

  const find = async (over: object) => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: { ...booking, ...over } } });
    open();
    fireEvent.change(screen.getByLabelText("Phone number you booked with"), { target: { value: "0712 345 678" } });
    fireEvent.click(screen.getByRole("button", { name: "Open my booking" }));
    await screen.findByText("Fri 15 Jan, 11:00 AM");
  };
  const deposit = { amountKes: 1000, isPaid: true, isKept: false, payBy: null, hasExpired: false, freeCancelUntil: "2027-01-14T08:00:00.000Z", lostIfCancelled: false };

  it("after the free time, says the deposit is kept and offers a call instead of rescheduling", async () => {
    await find({ canReschedule: false, amountDueKes: 1000, deposit: { ...deposit, lostIfCancelled: true } });
    expect(screen.queryByRole("button", { name: "Reschedule it" })).toBeNull();
    expect(screen.getByRole("link", { name: "Call the salon" }).getAttribute("href")).toMatch(/^tel:/);
    fireEvent.click(screen.getByRole("button", { name: "Cancel it" }));
    expect(screen.getByText(/the salon keeps your KSh\s1,000 deposit\.$/, { selector: "#dialog-description" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Pay the rest, KSh\s1,000, with M-Pesa$/ })).toBeTruthy();
  });

  it("in the free time, promises the deposit back", async () => {
    await find({ amountDueKes: 1000, deposit });
    fireEvent.click(screen.getByRole("button", { name: "Cancel it" }));
    expect(screen.getByText(/You get your KSh\s1,000 deposit back/)).toBeTruthy();
  });

  it("shows what the salon still has to send back", async () => {
    await find({ status: "CANCELLED", paymentStatus: "SUCCESS", canPay: false, canChange: false, canReschedule: false, amountDueKes: 0, deposit, refund: { amountKes: 1000, isPaid: false } });
    expect(screen.getByText("The salon will send back")).toBeTruthy();
  });
});
