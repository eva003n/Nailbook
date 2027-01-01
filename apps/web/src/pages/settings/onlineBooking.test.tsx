/** Staff screens for the booking rules, one-day changes, time off, cover and refunds. */
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import type { UserRole } from "@/lib/schemas";
import { badgeStatuses } from "@/lib/status";
import { RefundsDue } from "@/pages/payments/components/RefundsDue";
import { AskTimeOffPage } from "@/pages/technicians/AskTimeOffPage";
import { CoverPage } from "@/pages/technicians/CoverPage";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";
import { BookingRulesPage } from "./BookingRulesPage";
import { DayChangePage } from "./DayChangePage";
import { TimeOffRequests } from "./components/TimeOffRequests";

vi.mock("@/components/NotificationBell", () => ({ default: () => null, NotificationBell: () => null }));

const ID = "123e4567-e89b-42d3-a456-426614174000";
const signIn = (role: UserRole) =>
  useAuthStore.setState({ user: { id: ID, name: "Wanny", email: "w@example.com", role }, status: "authenticated", isAuthenticated: true });
const technician = {
  id: "t1", name: "Achieng", userId: ID, isActive: true, sortOrder: 0, serviceIds: [], timeOff: [],
  workingHours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, startTime: "08:00", endTime: "19:00", breakStart: null, breakEnd: null, isWorking: true })),
};
const request = { id: "r1", technicianId: "t1", type: "LEAVE", status: "WAITING", startsAt: "2099-02-01T11:00:00.000Z", endsAt: "2099-02-01T16:00:00.000Z", note: "Graduation", answer: null };
const rules = {
  depositsEnabled: false, depositPercent: 50, holdMinutes: 15, freeCancelHours: 24, minimumNoticeMinutes: 120, maxAdvanceDays: 30,
  cleanUpMinutes: 15, pedicureChairs: null, autoApprove: false, leaveDaysPerYear: 21,
};
const cover = {
  technician: { id: "t1", name: "Achieng" }, date: "2099-01-14",
  bookings: [
    { id: "b1", reference: "NB-1", appointmentAt: "2099-01-14T07:30:00.000Z", durationMinutes: 75, customer: { id: "c1", name: "Jane", phone: "254712000001" }, services: ["Gel"], freeTechnicians: [{ id: "t2", name: "Zawadi" }] },
    { id: "b2", reference: "NB-2", appointmentAt: "2099-01-14T11:00:00.000Z", durationMinutes: 60, customer: { id: "c2", name: "Grace", phone: "254712000002" }, services: ["Overlay"], freeTechnicians: [] },
  ],
};
const refund = {
  id: "f1", amountKes: 1250, reason: "The salon cancelled", createdAt: "2026-12-29T06:15:00.000Z",
  payment: { id: "p1", mpesaReceiptNumber: "TAE1", phoneNumber: "254701555062" },
  booking: { id: "b1", reference: "NB-1", appointmentAt: "2099-01-14T07:30:00.000Z", customer: { id: "c1", name: "Esther", phone: "254701555062" } },
};
const failure = (code: string, details?: object) => ({ response: { data: { error: { code, message: "No", details } } } });
const clash = { bookings: [{ id: "b9", reference: "NB-9", appointmentAt: "2099-01-14T13:30:00.000Z", customerName: "Brenda", reason: "x" }] };

function open(element: React.ReactNode, at = "/x", path = "/x") {
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[at]}>
        <Routes><Route path={path} element={element} /><Route path="*" element={<p>Another page</p>} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// The test browser has no dialogs of its own.
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false; };

beforeEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
  signIn("OWNER");
  vi.spyOn(api, "get").mockImplementation((url: string) => {
    const data =
      url === "/settings" ? rules
      : url === "/technicians" ? [technician]
      : url === "/technicians/time-off-requests" ? [request, { ...request, id: "r2", status: "REFUSED", answer: "Too busy" }]
      : url === "/payments/refunds" ? [refund]
      : url.endsWith("/cover") ? cover
      : url.endsWith("/leave") ? { year: 2026, allowance: 21, taken: 7, left: 14, sickDays: 0 }
      : technician;
    return Promise.resolve({ data: { data } });
  });
});

it("saves the rules as the API expects, and stops a number outside the limits", async () => {
  const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: { data: rules } });
  open(<BookingRulesPage />);
  const percent = await screen.findByLabelText("Deposit, %");
  await userEvent.clear(percent);
  await userEvent.type(percent, "140");
  const [save] = screen.getAllByRole("button", { name: "Save rules" });
  await userEvent.click(save!);
  expect(await screen.findByText("Enter a number from 1 to 100")).toBeTruthy();
  expect(patch).not.toHaveBeenCalled();
  await userEvent.clear(percent);
  await userEvent.type(percent, "40");
  await userEvent.click(screen.getByRole("switch", { name: "Ask for a deposit online" }));
  await userEvent.type(screen.getByLabelText("Pedicure chairs"), "2");
  await userEvent.click(save!);
  await waitFor(() => expect(patch).toHaveBeenCalledWith("/settings", { ...rules, depositsEnabled: true, depositPercent: 40, pedicureChairs: 2 }));
});

it("saves a switch straight away and keeps the numbers being typed", async () => {
  const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: { data: { ...rules, depositsEnabled: true } } });
  open(<BookingRulesPage />);
  const percent = await screen.findByLabelText<HTMLInputElement>("Deposit, %");
  await userEvent.clear(percent);
  await userEvent.type(percent, "40");
  const toggle = screen.getByRole("switch", { name: "Ask for a deposit online" });
  await userEvent.click(toggle);
  await waitFor(() => expect(useUiStore.getState().toasts.at(-1)?.message).toBe("New website bookings now ask for a deposit."));
  expect(patch.mock.calls).toEqual([["/settings", { depositsEnabled: true }]]);
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(percent.value).toBe("40");
});

it("puts a switch back when it couldn't be saved", async () => {
  vi.spyOn(api, "patch").mockRejectedValue(failure("INTERNAL_ERROR"));
  open(<BookingRulesPage />);
  const toggle = await screen.findByRole("switch", { name: "Ask for a deposit online" });
  await userEvent.click(toggle);
  await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("false"));
  expect(useUiStore.getState().toasts.at(-1)?.type).toBe("error");
});

it("keeps the rules page for the owner", () => {
  signIn("RECEPTIONIST");
  open(<BookingRulesPage />);
  expect(screen.getByText("Another page")).toBeTruthy();
});

it("shows bookings that don't fit a changed day, and saves only after a second press", async () => {
  const put = vi.spyOn(api, "put").mockRejectedValueOnce(failure("BOOKINGS_AFFECTED", clash)).mockResolvedValue({ data: { data: technician } });
  open(<DayChangePage />, "/t/t1?date=2099-01-14", "/t/:id");
  await userEvent.click(await screen.findByRole("radio", { name: /Not working/ }));
  await userEvent.click(screen.getByRole("button", { name: "Save this day" }));
  expect(await screen.findByText(/Brenda, Wed 14 Jan, 4:30 PM/)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Save anyway" }));
  await waitFor(() => expect(put.mock.calls.map((c) => c[1])).toEqual([{ isWorking: false, confirm: false }, { isWorking: false, confirm: true }]));
});

it("off sick goes to the bookings to cover", async () => {
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: cover } });
  open(<DayChangePage />, "/t/t1?date=2099-01-14", "/t/:id");
  await userEvent.click(await screen.findByRole("radio", { name: /Off sick/ }));
  await userEvent.click(screen.getByRole("button", { name: "Achieng is off sick on Wed 14 Jan" }));
  expect(await screen.findByText("Another page")).toBeTruthy();
  expect(post).toHaveBeenCalledWith("/technicians/t1/days/2099-01-14/sick", {});
});

it("gives a sick colleague's booking away at the same time", async () => {
  signIn("RECEPTIONIST");
  const post = vi.spyOn(api, "post").mockRejectedValue(failure("BOOKING_SLOT_UNAVAILABLE"));
  open(<CoverPage />, "/t/t1/cover?date=2099-01-14&sick=1", "/t/:id/cover");
  expect(await screen.findByRole("heading", { name: "Achieng is off sick" })).toBeTruthy();
  expect(screen.getByText("Nobody is free at this time.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /is working/ })).toBeNull(); // only the owner changes days
  await userEvent.click(screen.getByRole("button", { name: "Give to Zawadi" }));
  await waitFor(() => expect(post).toHaveBeenCalledWith("/bookings/b1/reschedule", { appointmentAt: "2099-01-14T07:30:00.000Z", technicianId: "t2" }));
  expect(screen.queryByText("Given to Zawadi")).toBeNull();
});

it("approving time off with a booking in the way names the booking", async () => {
  vi.spyOn(api, "post").mockRejectedValue(failure("TIME_OFF_CLASHES", clash));
  open(<TimeOffRequests technician={{ ...technician, dayChanges: [], weeksWithoutRest: [], timeOff: [] }} />);
  await userEvent.click(await screen.findByRole("button", { name: "Approve" }));
  expect((await screen.findByRole("link", { name: /Brenda/ })).getAttribute("href")).toBe("/admin/bookings/b9");
});

it("a technician asks for whole days, and sees answers and leave left", async () => {
  signIn("STAFF");
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: request } });
  open(<AskTimeOffPage />);
  expect(await screen.findByText("14 days left")).toBeTruthy();
  expect(await screen.findByText("Owner: “Too busy”")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Send to the owner" }));
  await waitFor(() => expect(post).toHaveBeenCalled());
  const [url, body] = post.mock.calls[0] as [string, { startsAt: string; endsAt: string; type: string }];
  expect(url).toBe("/technicians/time-off-requests");
  expect(body.type).toBe("LEAVE");
  expect(Date.parse(body.endsAt) - Date.parse(body.startsAt)).toBe(24 * 3_600_000);
});

it("records a refund against the payment it belongs to", async () => {
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: {} } });
  open(<RefundsDue />);
  await userEvent.click(await screen.findByRole("button", { name: "Record the refund to Esther" }));
  await userEvent.click(screen.getByRole("button", { name: "Yes, record the refund" }));
  await waitFor(() => expect(post).toHaveBeenCalledWith("/payments/p1/refund", { reason: undefined }));
});

it("says when a deposit is waited for, and when it is paid", () => {
  const of = (over: object) => badgeStatuses({ status: "PENDING", paymentStatus: "PENDING", depositPaid: false, awaitingDeposit: false, ...over });
  expect(of({ awaitingDeposit: true })).toEqual({ booking: "AWAITING_DEPOSIT", payment: "PENDING" });
  expect(of({ depositPaid: true })).toEqual({ booking: "PENDING", payment: "DEPOSIT_PAID" });
  expect(of({ depositPaid: true, paymentStatus: "SUCCESS", status: "COMPLETED" }).payment).toBe("SUCCESS");
  expect(of({ depositPaid: true, paymentStatus: "IN_REVIEW" }).payment).toBe("IN_REVIEW");
});
