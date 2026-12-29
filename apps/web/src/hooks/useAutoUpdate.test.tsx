import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceWorkerProvider } from "@/hooks/useServiceWorkerContext";
import { useAutoUpdate } from "@/hooks/useAutoUpdate";

const mocks = vi.hoisted(() => ({
  needRefresh: false,
  updateServiceWorker: vi.fn(),
  reloadPage: vi.fn(),
}));

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: () => ({
    needRefresh: [mocks.needRefresh, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: mocks.updateServiceWorker,
  }),
}));
vi.mock("@/lib/reloadPage", () => ({ reloadPage: mocks.reloadPage }));

let queryClient: QueryClient;
let serviceWorker: EventTarget & { controller: object | null };

function setup() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ServiceWorkerProvider>
        <MemoryRouter initialEntries={["/admin/bookings/new"]}>{children}</MemoryRouter>
      </ServiceWorkerProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(
    () => {
      useAutoUpdate();
      return useNavigate();
    },
    { wrapper },
  );
  return (to: string) => act(async () => { await result.current(to); });
}

const changeController = () => act(() => { serviceWorker.dispatchEvent(new Event("controllerchange")); });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.needRefresh = false;
  queryClient = new QueryClient();
  serviceWorker = Object.assign(new EventTarget(), { controller: {} });
  Object.defineProperty(navigator, "serviceWorker", { value: serviceWorker, configurable: true });
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("useAutoUpdate", () => {
  it("waits for a page change, then updates and reloads", async () => {
    mocks.needRefresh = true;
    const go = setup();
    expect(mocks.updateServiceWorker).not.toHaveBeenCalled();

    await go("/admin/bookings/new?date=2026-12-27");
    expect(mocks.updateServiceWorker).not.toHaveBeenCalled();

    await go("/admin/dashboard");
    expect(mocks.updateServiceWorker).toHaveBeenCalledOnce();
    changeController();
    expect(mocks.reloadPage).toHaveBeenCalledOnce();
  });

  it("does nothing on a page change when there is no new version", async () => {
    const go = setup();
    await go("/admin/dashboard");
    expect(mocks.updateServiceWorker).not.toHaveBeenCalled();
    expect(mocks.reloadPage).not.toHaveBeenCalled();
  });

  it("waits for a save in progress", async () => {
    mocks.needRefresh = true;
    const go = setup();
    let finish = () => {};
    const saving = queryClient.getMutationCache()
      .build(queryClient, { mutationFn: () => new Promise<void>((resolve) => { finish = resolve; }) });
    let done: Promise<unknown> = Promise.resolve();
    await act(async () => { done = saving.execute(undefined); });

    await go("/admin/dashboard");
    expect(mocks.updateServiceWorker).not.toHaveBeenCalled();

    await act(async () => { finish(); await done; });
    await waitFor(() => expect(mocks.updateServiceWorker).toHaveBeenCalledOnce());
  });

  it("reloads on the next page change when another tab updated", async () => {
    const go = setup();
    changeController();
    expect(mocks.reloadPage).not.toHaveBeenCalled();

    await go("/admin/dashboard");
    expect(mocks.reloadPage).toHaveBeenCalledOnce();
  });

  it("ignores the first install", async () => {
    serviceWorker.controller = null;
    const go = setup();
    changeController();
    await go("/admin/dashboard");
    expect(mocks.reloadPage).not.toHaveBeenCalled();
  });
});
