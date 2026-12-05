import { AdminConfigurationReadinessSchema, AdminPreparationStationsSchema, AdminRestaurantSettingsSchema, AdminSettingsPatchInputSchema, AdminSettingsPatchResultSchema, AdminWebsiteNavigationSchema, OperationalEmergencyInputSchema, OperationalEmergencyStateSchema, PaymentDestinationVerificationInputSchema, PaymentDestinationVerificationResultSchema, PreparationStationsDraftInputSchema, PreparationStationsSettingsSchema, PreparationStationsVerificationResultSchema, PublicRestaurantSettingsSchema, PublicWebsiteNavigationSchema, ProtectedQrOrderingSuspensionSchema, QrOrderingSuspensionInputSchema, QrOrderingSuspensionSchema, RestaurantSettingsDraftInputSchema, RestaurantSettingsVerificationResultSchema, RestaurantSettingsWorkflowInputSchema, WebsiteNavigationDraftInputSchema, WebsiteNavigationSettingsSchema, type AdminConfigurationReadiness, type AdminPreparationStations, type AdminRestaurantSettings, type AdminWebsiteNavigation, type OperationalEmergencyInput, type OperationalEmergencyState, type PreparationStationsSettings, type PublicRestaurantSettings, type PublicWebsiteNavigation, type ProtectedQrOrderingSuspension, type QrOrderingSuspension, type RestaurantSettings, type WebsiteNavigationSettings } from "../../packages/contracts/src";
import { ApiErrorSchema } from "../../packages/contracts/src";

export async function getPublicRestaurantSettings(locale: PublicRestaurantSettings["locale"]): Promise<PublicRestaurantSettings> {
  return request(`/api/v1/public/restaurant-settings?locale=${encodeURIComponent(locale)}`, PublicRestaurantSettingsSchema);
}

export async function getPublicWebsiteNavigation(locale: PublicWebsiteNavigation["locale"], signal?: AbortSignal): Promise<PublicWebsiteNavigation> {
  return request(`/api/v1/public/site-navigation?locale=${encodeURIComponent(locale)}`, PublicWebsiteNavigationSchema, { signal });
}

export async function getAdminWebsiteNavigation(): Promise<AdminWebsiteNavigation> {
  return request("/api/v1/admin/site-navigation", AdminWebsiteNavigationSchema);
}

export async function saveWebsiteNavigationDraft(expectedRevision: number, settings: WebsiteNavigationSettings, csrf: string) {
  const payload = WebsiteNavigationDraftInputSchema.parse({ expectedRevision, settings: WebsiteNavigationSettingsSchema.parse(settings) });
  return request("/api/v1/admin/site-navigation/drafts", undefined, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  }) as Promise<{ revision: number; state: "draft" }>;
}

export async function verifyWebsiteNavigation(revision: number, csrf: string) {
  const payload = RestaurantSettingsWorkflowInputSchema.parse({ expectedRevision: revision });
  return request(`/api/v1/admin/site-navigation/${revision}/verify`, RestaurantSettingsVerificationResultSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function transitionWebsiteNavigation(revision: number, action: "approve" | "publish", csrf: string) {
  const payload = RestaurantSettingsWorkflowInputSchema.parse({ expectedRevision: revision });
  return request(`/api/v1/admin/site-navigation/${revision}/${action}`, undefined, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  }) as Promise<{ revision: number; state: "approved" | "published" }>;
}

export async function getAdminRestaurantSettings(): Promise<AdminRestaurantSettings> {
  return request("/api/v1/admin/restaurant-settings", AdminRestaurantSettingsSchema);
}

export async function getAdminSettings(): Promise<AdminRestaurantSettings> {
  return request("/api/v1/admin/settings", AdminRestaurantSettingsSchema);
}

export async function getQrOrderingSuspension(): Promise<QrOrderingSuspension> {
  return request("/api/v1/admin/qr-ordering-suspension", QrOrderingSuspensionSchema);
}

export async function setQrOrderingSuspension(suspended: boolean, expectedRevision: number, csrf: string): Promise<QrOrderingSuspension> {
  const payload = QrOrderingSuspensionInputSchema.parse({ suspended, expectedRevision });
  return request("/api/v1/admin/qr-ordering-suspension", QrOrderingSuspensionSchema, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function getProtectedQrOrderingSuspension(): Promise<ProtectedQrOrderingSuspension> {
  return request("/api/v1/admin/protected/qr-ordering-suspension", ProtectedQrOrderingSuspensionSchema);
}

export async function setProtectedQrOrderingSuspension(suspended: boolean, expectedRevision: number, csrf: string): Promise<ProtectedQrOrderingSuspension> {
  const payload = QrOrderingSuspensionInputSchema.parse({ suspended, expectedRevision });
  return request("/api/v1/admin/protected/qr-ordering-suspension", ProtectedQrOrderingSuspensionSchema, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function getOperationalEmergency(localDevelopment: boolean): Promise<OperationalEmergencyState> {
  const path = localDevelopment ? "/api/v1/admin/operational-emergency" : "/api/v1/admin/protected/operational-emergency";
  return request(path, OperationalEmergencyStateSchema);
}

export async function setOperationalEmergency(
  localDevelopment: boolean,
  input: OperationalEmergencyInput,
  csrf: string,
): Promise<OperationalEmergencyState> {
  const payload = OperationalEmergencyInputSchema.parse(input);
  const path = localDevelopment ? "/api/v1/admin/operational-emergency" : "/api/v1/admin/protected/operational-emergency";
  return request(path, OperationalEmergencyStateSchema, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function patchAdminSettings(expectedRevision: number, settings: Partial<RestaurantSettings>, csrf: string) {
  const payload = AdminSettingsPatchInputSchema.parse({ expectedRevision, ...settings });
  return request("/api/v1/admin/settings", AdminSettingsPatchResultSchema, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function saveRestaurantSettingsDraft(expectedRevision: number, settings: RestaurantSettings, csrf: string) {
  const payload = RestaurantSettingsDraftInputSchema.parse({ expectedRevision, settings });
  return request("/api/v1/admin/restaurant-settings/drafts", undefined, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function transitionRestaurantSettings(revision: number, action: "approve" | "publish", expectedRevision: number, csrf: string) {
  const payload = RestaurantSettingsWorkflowInputSchema.parse({ expectedRevision });
  return request(`/api/v1/admin/restaurant-settings/${revision}/${action}`, undefined, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function verifyRestaurantSettings(revision: number, csrf: string) {
  const payload = RestaurantSettingsWorkflowInputSchema.parse({ expectedRevision: revision });
  return request(`/api/v1/admin/restaurant-settings/${revision}/verify`, RestaurantSettingsVerificationResultSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function verifyPaymentDestination(revision: number, verifiedMethods: Array<"bank_transfer" | "promptpay">, csrf: string) {
  const payload = PaymentDestinationVerificationInputSchema.parse({ expectedRevision: revision, verifiedMethods, confirmed: true });
  return request(`/api/v1/admin/restaurant-settings/${revision}/verify-payment-destination`, PaymentDestinationVerificationResultSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function getPreparationStations(): Promise<AdminPreparationStations> {
  return request("/api/v1/admin/preparation-stations", AdminPreparationStationsSchema);
}

export async function savePreparationStationsDraft(expectedRevision: number, settings: PreparationStationsSettings, csrf: string) {
  const payload = PreparationStationsDraftInputSchema.parse({ expectedRevision, settings: PreparationStationsSettingsSchema.parse(settings) });
  return request("/api/v1/admin/preparation-stations/drafts", undefined, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  }) as Promise<{ revision: number; state: "draft" }>;
}

export async function transitionPreparationStations(revision: number, action: "approve" | "publish", csrf: string) {
  const payload = RestaurantSettingsWorkflowInputSchema.parse({ expectedRevision: revision });
  return request(`/api/v1/admin/preparation-stations/${revision}/${action}`, undefined, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  }) as Promise<{ revision: number; state: "approved" | "published" }>;
}

export async function verifyPreparationStations(revision: number, csrf: string) {
  const payload = RestaurantSettingsWorkflowInputSchema.parse({ expectedRevision: revision });
  return request(`/api/v1/admin/preparation-stations/${revision}/verify`, PreparationStationsVerificationResultSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
  });
}

export async function getConfigurationReadiness(): Promise<AdminConfigurationReadiness> {
  return request("/api/v1/admin/configuration/readiness", AdminConfigurationReadinessSchema);
}

async function request<S extends { parse: (value: unknown) => unknown } | undefined>(path: string, schema: S, init: RequestInit = {}) {
  const response = await fetch(path, { ...init, credentials: "same-origin", referrerPolicy: "no-referrer", headers: { Accept: "application/json", ...init.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "The settings request could not be completed.");
  }
  return (schema ? schema.parse(body) : body) as S extends { parse: (value: unknown) => infer R } ? R : unknown;
}
