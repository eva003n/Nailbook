/** What a technician sees of a colleague's booking, and how they find a client. The API enforces the same rules. */
import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useAuthStore } from "@/store/auth.store";
import { BookingDetailPage } from "./BookingDetailPage";
import { ClientPicker, EMPTY_CLIENT, type ClientChoice } from "./components/ClientPicker";

vi.mock("@/components/NotificationBell", () => ({ default: () => null, NotificationBell: () => null }));

const ID = "123e4567-e89b-42d3-a456-426614174000";
const signIn = (role: "OWNER" | "STAFF") =>
  useAuthStore.setState({ user: { id: ID, name: "Aisha", email: "aisha@example.com", role }, status: "authenticated", isAuthenticated: true });

const booking = (over: object) => ({
  id: ID, reference: "NB-1", status: "APPROVED", paymentStatus: "PENDING", appointmentAt: "2099-01-14T11:00:00.000Z",
  priceKes: 1500, durationMinutes: 60, notes: null, createdAt: "2026-01-01T00:00:00.000Z",
  services: [{ service: { id: ID, name: "Gel" }, technician: { id: "t2", name: "Njeri" } }], ...over,
});

function openBooking(data: object) {
  vi.spyOn(api, "get").mockResolvedValue({ data: { data } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/b/${ID}`]}><Routes><Route path="/b/:id" element={<BookingDetailPage />} /></Routes></MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
  signIn("STAFF");
});

describe("booking details for a technician", () => {
  it("a colleague's booking has no contact details or actions", async () => {
    openBooking(booking({ limited: true, customer: { id: null, name: "Jane", phone: null, email: null } }));
    expect(await screen.findByText("Njeri's client")).toBeTruthy();
    expect(screen.getByText(/Ask the owner to change it/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Call" })).toBeNull();
    for (const name of ["Cancel booking", "Reschedule", "Send M-Pesa prompt", "Add a note"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  });

  it("their own booking has both", async () => {
    openBooking(booking({ limited: false, customer: { id: ID, name: "Peter Otieno", phone: "254722000111", email: null } }));
    expect(await screen.findByRole("link", { name: "Call" })).toBeTruthy();
    for (const name of ["Cancel booking", "Reschedule", "Send M-Pesa prompt", "Add a note"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
  });
});

describe("choosing a client", () => {
  function Picker() {
    const [value, setValue] = useState<ClientChoice>(EMPTY_CLIENT);
    return <QueryClientProvider client={queryClient}><ClientPicker value={value} onChange={setValue} /></QueryClientProvider>;
  }

  it("a technician looks up a full phone number", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: { id: ID, name: "Jane" } } });
    render(<Picker />);
    const field = screen.getByLabelText("Client's phone number");
    await userEvent.type(field, "0712345");
    expect(post).not.toHaveBeenCalled();
    await userEvent.type(field, "678");
    await userEvent.click(await screen.findByText("Book for Jane"));
    expect(post).toHaveBeenCalledWith("/customers/lookup", { phone: "254712345678" });
    expect(screen.getByText("Change")).toBeTruthy();
  });

  it("an unknown number carries over to the new client form", async () => {
    vi.spyOn(api, "post").mockResolvedValue({ data: { data: null } });
    render(<Picker />);
    await userEvent.type(screen.getByLabelText("Client's phone number"), "0712345678");
    await userEvent.click(await screen.findByText("Add a new client"));
    expect((screen.getByLabelText("Phone") as HTMLInputElement).value).toBe("712 345 678");
  });
});

it("signing out forgets what was loaded", () => {
  queryClient.setQueryData(["customers"], ["Jane Wanjiku"]);
  useAuthStore.getState().clearAuth();
  expect(queryClient.getQueryData(["customers"])).toBeUndefined();
});
