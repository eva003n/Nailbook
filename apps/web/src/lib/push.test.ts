import { describe, expect, it } from "vitest";
import { alertUrl, readPush, vapidKey } from "./push";

/** The shape the worker sends: apps/worker/src/notification/processors/push-sender.ts */
const sent = JSON.stringify({
  title: "New booking to approve", body: "Jane, Gel, Thu 14 Jan, 2:00 PM", icon: "/icons/192.png",
  data: { url: "/admin/bookings/b1", notificationId: "n1" }, tag: "n1",
});

describe("readPush", () => {
  it("shows the title and message, and remembers the booking", () => {
    expect(readPush(sent)).toEqual({
      title: "New booking to approve",
      options: { body: "Jane, Gel, Thu 14 Jan, 2:00 PM", icon: "/icons/192.png", tag: "n1", data: { url: "/admin/bookings/b1" } },
    });
  });

  it.each([undefined, "", "not json", "null", "[]", '{"title":5}'])("still shows an alert for %j", (payload) => {
    expect(readPush(payload)).toMatchObject({
      title: "Nailbook", options: { body: "You have a new notification.", data: { url: "/admin/dashboard" } },
    });
  });
});

describe("alertUrl", () => {
  const origin = "https://nailbook.co.ke";
  it("opens the booking", () => {
    expect(alertUrl({ url: "/admin/bookings/b1" }, origin)).toBe(`${origin}/admin/bookings/b1`);
  });
  it.each([null, {}, { url: "https://evil.example/x" }, { url: "//evil.example" }, { url: "http://[" }])("opens My day or Today for %j", (data) => {
    expect(alertUrl(data, origin)).toBe(`${origin}/admin/dashboard`);
  });
});

it("reads a web-safe key without padding", () => {
  expect([...new Uint8Array(vapidKey("-_8"))]).toEqual([251, 255]);
});
