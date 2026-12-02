// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { notifyStaffWhenOffScreen, requestStaffNotificationPermission, staffNotificationPermission } from "../../apps/staff/src/staff-notifications";

class FakeNotification {
  static permission: NotificationPermission = "default";
  static requestPermission = vi.fn(async () => {
    FakeNotification.permission = "granted";
    return "granted" as NotificationPermission;
  });
  static created: { title: string; options?: NotificationOptions }[] = [];

  constructor(title: string, options?: NotificationOptions) {
    FakeNotification.created.push({ title, options });
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeNotification.permission = "default";
  FakeNotification.requestPermission.mockClear();
  FakeNotification.created = [];
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
});

describe("staff browser notifications", () => {
  it("requests permission only when explicitly called", async () => {
    vi.stubGlobal("Notification", FakeNotification);

    expect(staffNotificationPermission()).toBe("default");
    expect(FakeNotification.requestPermission).not.toHaveBeenCalled();
    await expect(requestStaffNotificationPermission()).resolves.toBe("granted");
    expect(FakeNotification.requestPermission).toHaveBeenCalledOnce();
  });

  it("sends only generic alerts while hidden with granted permission", () => {
    vi.stubGlobal("Notification", FakeNotification);
    FakeNotification.permission = "granted";

    expect(notifyStaffWhenOffScreen("kitchen")).toBe(false);
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    expect(notifyStaffWhenOffScreen("cleaning")).toBe(true);
    expect(FakeNotification.created).toEqual([{
      title: "NONNA staff alert",
      options: { body: "New cleaning work needs staff attention.", tag: "nonna-cleaning-staff-alert" },
    }]);
  });

  it("does not create notifications when permission is denied or unavailable", () => {
    vi.stubGlobal("Notification", FakeNotification);
    FakeNotification.permission = "denied";
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    expect(notifyStaffWhenOffScreen("kitchen")).toBe(false);
    expect(FakeNotification.created).toHaveLength(0);

    vi.stubGlobal("Notification", undefined);
    expect(staffNotificationPermission()).toBe("unsupported");
    expect(notifyStaffWhenOffScreen("kitchen")).toBe(false);
    expect(FakeNotification.created).toHaveLength(0);
  });
});
