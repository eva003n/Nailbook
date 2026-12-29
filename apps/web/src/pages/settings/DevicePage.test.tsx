import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DevicePage } from "./DevicePage";

const install = vi.hoisted(() => ({ isInstallable: false, isInstalled: false, promptInstall: vi.fn() }));

vi.mock("@/hooks/useInstallPrompt", () => ({ useInstallPromptContext: () => install }));
vi.mock("./sections/Alerts", () => ({ Alerts: () => null }));
vi.mock("@/components/NotificationBell", () => ({ default: () => null, NotificationBell: () => null }));

function open(userAgent: string) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  render(<MemoryRouter><DevicePage /></MemoryRouter>);
}

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 5) Chrome/140 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1";
const LAPTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140 Safari/537.36";

describe("DevicePage install guide", () => {
  beforeEach(() => { install.isInstalled = false; });
  afterEach(() => { vi.restoreAllMocks(); });

  it.each([
    ["Android", ANDROID, true, false],
    ["iPhone", IPHONE, false, true],
    ["laptop", LAPTOP, true, true],
  ])("shows the right guide on %s", (_device, userAgent, android, iphone) => {
    open(userAgent);
    expect(screen.queryByText("On Android") !== null).toBe(android);
    expect(screen.queryByText("On iPhone") !== null).toBe(iphone);
  });

  it("shows no guide once installed", () => {
    install.isInstalled = true;
    open(ANDROID);
    expect(screen.queryByText("On Android")).toBeNull();
    expect(screen.getByText("Nailbook is installed on this device.")).toBeTruthy();
  });
});
