/** The owner makes a login, and the person chooses their own password. */
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sideItems } from "@/components/layout/navConfig";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { SetPassword } from "@/pages/SetPassword";
import { useAuthStore } from "@/store/auth.store";
import { Logins } from "./sections/Logins";

const OWNER = "123e4567-e89b-42d3-a456-426614174000";
const member = (over: object) => ({
  id: "f1", name: "Faith Wambui", email: "faith@example.com", role: "RECEPTIONIST", isActive: true, hasPassword: false,
  linkExpiresAt: "2099-01-16T07:40:00.000Z", technician: null, ...over,
});
const owner = member({ id: OWNER, name: "Wanny", email: "wanny@example.com", role: "OWNER", hasPassword: true });
const zawadi = { id: "t1", name: "Zawadi", userId: null, isActive: true, sortOrder: 0, serviceIds: [], workingHours: [], timeOff: [] };
const TOKEN = "k7QmSecretTokenForThisTest";

const show = (element: React.ReactNode, path = "/") =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={element} />
          <Route path="/admin/set-password" element={<SetPassword />} />
          <Route path="/admin/dashboard" element={<p>Dashboard</p>} />
          <Route path="/admin/login" element={<p>Log in page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
const fails = (code: string) => Object.assign(new Error(code), { response: { data: { error: { code } } } });

beforeEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
  useAuthStore.setState({ user: { id: OWNER, name: "Wanny", email: "wanny@example.com", role: "OWNER" }, status: "authenticated", isAuthenticated: true });
  vi.spyOn(api, "get").mockImplementation(async (url) => ({ data: { data: url === "/team" ? [owner, member({})] : [zawadi] } }));
});

describe("logins in Settings", () => {
  it("shows who hasn't chosen a password, and can't manage the owner", async () => {
    show(<Logins />);
    expect(await screen.findByText("Hasn't chosen a password yet")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Manage/ })).toHaveLength(1);
  });

  it("adds a technician's login and shows the one-time link", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: { token: TOKEN, member: member({ id: "z1", name: "Zawadi", role: "STAFF" }) } } });
    show(<Logins />);
    const add = await screen.findByRole("button", { name: "Add login" });
    await waitFor(() => expect(add).toHaveProperty("disabled", false));
    await userEvent.click(add);
    await userEvent.type(screen.getByLabelText("Their email"), "zawadi@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Create login" }));
    expect(post).toHaveBeenCalledWith("/team", { role: "STAFF", technicianId: "t1", name: "Zawadi", email: "zawadi@example.com" });
    expect(await screen.findByLabelText("One-time link")).toHaveProperty("value", `${window.location.origin}/admin/set-password#${TOKEN}`);
  });

  it("asks a receptionist's name instead", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: { token: TOKEN, member: member({}) } } });
    show(<Logins />);
    const add = await screen.findByRole("button", { name: "Add login" });
    await waitFor(() => expect(add).toHaveProperty("disabled", false));
    await userEvent.click(add);
    await userEvent.click(screen.getByRole("radio", { name: /Receptionist/ }));
    await userEvent.type(screen.getByLabelText("Their name"), "Faith Wambui");
    await userEvent.type(screen.getByLabelText("Their email"), "faith@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Create login" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/team", { role: "RECEPTIONIST", name: "Faith Wambui", email: "faith@example.com" }));
  });

  it("turns a login off", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: {} });
    show(<Logins />);
    await userEvent.click(await screen.findByRole("button", { name: "Manage Faith Wambui's login" }));
    await userEvent.click(screen.getByRole("button", { name: "Turn this login off" }));
    expect(patch).toHaveBeenCalledWith("/team/f1", { isActive: false });
  });
});

describe("choosing a password", () => {
  const path = `/admin/set-password#${TOKEN}`;

  it("saves it and logs in", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: { name: "Faith Wambui", email: "faith@example.com" } } });
    const login = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ login });
    show(null, path);
    await userEvent.type(await screen.findByLabelText("New password"), "purple nails on friday");
    await userEvent.type(screen.getByLabelText("New password again"), "purple nails on friday");
    await userEvent.click(screen.getByRole("button", { name: "Save and log in" }));
    expect(await screen.findByText("Dashboard")).toBeTruthy();
    expect(post).toHaveBeenCalledWith("/auth/set-password", { token: TOKEN, password: "purple nails on friday" });
    expect(login).toHaveBeenCalledWith("faith@example.com", "purple nails on friday");
  });

  it("explains a link that no longer works", async () => {
    vi.spyOn(api, "post").mockRejectedValue(fails("LINK_EXPIRED"));
    show(null, path);
    expect(await screen.findByRole("heading", { name: "This link no longer works" })).toBeTruthy();
  });
});

it("the receptionist's menu has every client but no payments", () => {
  const labels = sideItems("RECEPTIONIST").map((i) => i.label);
  expect(labels).toContain("Clients");
  expect(labels).not.toContain("Payments");
});
