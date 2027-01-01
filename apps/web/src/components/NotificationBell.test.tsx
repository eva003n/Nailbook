import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { useSSE } from "@/hooks/useSSE";
import { api } from "@/lib/api";
import { subscribeSSE } from "@/lib/sse";
import NotificationBell from "./NotificationBell";

vi.mock("@/lib/sse");
vi.mock("@/lib/api", () => ({ api: { get: vi.fn() }, default: { head: vi.fn() } }));

const StaffScreen = () => {
  useSSE();
  return <NotificationBell />;
};

it("shows the dot when an alert arrives, without a click", async () => {
  const handlers = new Map<string, () => void>();
  vi.mocked(subscribeSSE).mockImplementation((event, handler) => {
    handlers.set(event, handler as () => void);
    return () => undefined;
  });
  const count = (n: number) => vi.mocked(api.get).mockResolvedValue({ data: { data: { count: n } } });
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
  count(0);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter><StaffScreen /></MemoryRouter>
    </QueryClientProvider>,
  );
  await vi.waitFor(() => expect(client.getQueryData(["notifications", "unread-count"])).toEqual({ count: 0 }));
  expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();
  count(1);
  act(() => handlers.get("notification.new")!());
  expect(await screen.findByRole("button", { name: "Notifications, 1 unread" })).toBeTruthy();
});
