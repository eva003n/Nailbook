/** Opening the site while logged out must not throw away what the page is still loading. */
import { AxiosError } from "axios";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { SetPassword } from "@/pages/SetPassword";
import { BookPage } from "@/pages/site/BookPage";
import { useAuthStore } from "./auth.store";

const loggedOut = () => new AxiosError("Unauthorized", "ERR_BAD_REQUEST", undefined, undefined, { status: 401 } as never);
const service = { id: "123e4567-e89b-42d3-a456-426614174000", name: "Gel Polish", description: null, category: "MANICURE", priceKes: 1500, durationMinutes: 75 };
const rules = { depositsEnabled: false, depositPercent: 50, holdMinutes: 15, freeCancelHours: 24, minimumNoticeMinutes: 120, maxAdvanceDays: 30, version: "50-15-24", text: [] };

/** Answers wait here until the test lets them through, like a slow connection. */
let answerPage: () => void;

beforeEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
  useAuthStore.setState({ user: null, status: "unknown", isAuthenticated: false, isLoading: false });
  const slow = new Promise<void>((resolve) => { answerPage = resolve; });
  vi.spyOn(api, "get").mockImplementation(async (url) => {
    if (url === "/auth/me") throw loggedOut();
    await slow;
    return { data: { data: url === "/public/services" ? [service] : url === "/public/booking-rules" ? rules : [] } };
  });
  vi.spyOn(api, "post").mockImplementation(async () => {
    await slow;
    return { data: { data: { name: "Faith Wambui", email: "faith@example.com" } } };
  });
});

async function open(path: string, page: React.ReactNode) {
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
    </QueryClientProvider>,
  );
  await act(() => useAuthStore.getState().initialize());
  expect(useAuthStore.getState().status).toBe("unauthenticated");
  await act(async () => answerPage());
}

it("shows the services on the booking page", async () => {
  await open("/book", <BookPage />);
  expect((await screen.findAllByText("Gel Polish")).length).toBeGreaterThan(0);
});

it("shows the form for choosing a password", async () => {
  await open("/admin/set-password#k7QmSecretTokenForThisTest", <SetPassword />);
  expect(await screen.findByLabelText("New password")).toBeTruthy();
});

it("still clears loaded data on logging out", async () => {
  vi.spyOn(api, "delete").mockResolvedValue({});
  queryClient.setQueryData(["customers"], ["private"]);
  await useAuthStore.getState().logout();
  expect(queryClient.getQueryData(["customers"])).toBeUndefined();
});
