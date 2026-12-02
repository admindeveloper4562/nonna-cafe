export type StaffNotificationPermission = NotificationPermission | "unsupported";

export function staffNotificationPermission(): StaffNotificationPermission {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission;
}

export async function requestStaffNotificationPermission(): Promise<StaffNotificationPermission> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return "default";
  }
}

export function notifyStaffWhenOffScreen(kind: "kitchen" | "cleaning"): boolean {
  if (typeof Notification === "undefined" || typeof document === "undefined"
    || Notification.permission !== "granted" || document.visibilityState !== "hidden") return false;
  try {
    new Notification("NONNA staff alert", {
      body: kind === "kitchen" ? "New kitchen work needs staff attention." : "New cleaning work needs staff attention.",
      tag: `nonna-${kind}-staff-alert`,
    });
    return true;
  } catch {
    return false;
  }
}
