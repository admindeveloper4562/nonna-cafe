import type { Page } from "@playwright/test";

export async function publishSyntheticTransferPolicy(page: Page) {
  await page.evaluate(async () => {
    type Json = Record<string, unknown>;
    const call = async (path: string, status: number, method = "GET", body?: Json, csrf?: string) => {
      const headers: Record<string, string> = { Accept: "application/json", Origin: location.origin };
      if (body) headers["Content-Type"] = "application/json";
      if (csrf) headers["X-CSRF-Token"] = csrf;
      const response = await fetch(path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      const payload = await response.json().catch(() => ({})) as Json;
      if (response.status !== status) throw new Error(`${method} ${path}: expected ${status}, received ${response.status}: ${JSON.stringify(payload)}`);
      return payload;
    };

    const owner = await call("/api/v1/auth/dev/session", 201, "POST", { userId: "dev-owner" });
    const csrf = String(owner.csrfToken);
    const settings = await call("/api/v1/admin/restaurant-settings", 200) as { latestRevision: number };
    const draft = await call("/api/v1/admin/settings", 200, "PATCH", {
      expectedRevision: settings.latestRevision,
      displayNameTh: "ร้านทดสอบสังเคราะห์",
      openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "closed", opensAt: null, closesAt: null })),
      paymentPolicy: {
        acceptedMethods: ["cash", "bank_transfer"], officialQrMediaAssetId: null, vatRatePercent: null,
        destination: { bankName: "Synthetic Bank", accountHolderName: "Synthetic Account", accountNumber: "1234567890",
          promptPayIdentifier: null, instructionsTh: null, instructionsEn: null },
      },
    }, csrf);
    const revision = Number(draft.revision);
    await call(`/api/v1/admin/restaurant-settings/${revision}/verify`, 200, "POST", { expectedRevision: revision }, csrf);
    await call(`/api/v1/admin/restaurant-settings/${revision}/verify-payment-destination`, 200, "POST",
      { expectedRevision: revision, verifiedMethods: ["bank_transfer"], confirmed: true }, csrf);
    await call(`/api/v1/admin/restaurant-settings/${revision}/approve`, 200, "POST", { expectedRevision: revision }, csrf);
    await call(`/api/v1/admin/restaurant-settings/${revision}/publish`, 200, "POST", { expectedRevision: revision }, csrf);
    await call("/api/v1/auth/logout", 204, "POST", {}, csrf);
  });
}
