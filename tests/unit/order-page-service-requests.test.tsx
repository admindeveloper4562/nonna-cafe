// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

const api = vi.hoisted(() => ({
  menu: vi.fn(), settings: vi.fn(), table: vi.fn(), orders: vi.fn(), submitOrder: vi.fn(),
  editOrder: vi.fn(), cancelOrder: vi.fn(), history: vi.fn(), submitService: vi.fn(),
}));

vi.mock("../../src/client/public-api", () => ({ fetchAllPublicMenu: api.menu }));
vi.mock("../../src/client/business-settings-api", () => ({ getPublicRestaurantSettings: api.settings }));
vi.mock("../../src/client/guest-ordering-api", () => ({
  resolveGuestTableQr: api.table,
  getGuestCurrentOrders: api.orders,
  submitGuestOrder: api.submitOrder,
  editGuestOrder: api.editOrder,
  cancelGuestOrder: api.cancelOrder,
  GuestOrderError: class GuestOrderError extends Error { constructor(readonly status: number, message: string) { super(message); } },
  GuestTableError: class GuestTableError extends Error { constructor(readonly status: number, message: string) { super(message); } },
}));
vi.mock("../../src/client/service-requests-api", () => ({
  getGuestServiceRequests: api.history,
  submitGuestServiceRequest: api.submitService,
  ServiceRequestError: class ServiceRequestError extends Error { constructor(readonly status: number, message: string) { super(message); } },
}));

import { OrderPage } from "../../apps/web/src/OrderPage";

const receipt = {
  id: "00000000-0000-4000-8000-000000000501", type: "assistance", quantity: 1,
  status: "requested", revision: 1, pricingState: "no_charge", unitPriceSatang: 0, totalSatang: 0,
  createdAt: "2026-11-30T04:00:00.000Z", updatedAt: "2026-11-30T04:00:00.000Z", synthetic: true as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  api.menu.mockResolvedValue({ categories: [], items: [] });
  api.settings.mockResolvedValue(null);
  api.table.mockResolvedValue({ table: { id: "table-1", displayId: "T-1", zoneName: "Synthetic zone" }, synthetic: true });
  api.orders.mockResolvedValue({ orders: [], totalSatang: 0, synthetic: true });
  api.history.mockResolvedValue({ requests: [], synthetic: true });
  api.submitService.mockResolvedValue(receipt);
});

test("service history failure does not block ordering or hide a saved request, and can show persisted acknowledgement", async () => {
  api.history.mockRejectedValueOnce(new Error("initial read failure"))
    .mockRejectedValueOnce(new Error("temporary read failure"))
    .mockResolvedValueOnce({ requests: [{ ...receipt, status: "acknowledged", revision: 2 }], synthetic: true });

  render(<OrderPage locator={"a".repeat(48)} locale="en" />);
  await screen.findByRole("heading", { name: "Table T-1" });
  expect((await screen.findByRole("alert")).textContent).toContain("Request status could not be loaded");
  fireEvent.click(screen.getByRole("button", { name: "Ask for assistance" }));

  expect((await screen.findByRole("status")).textContent).toContain("Your request has been sent to staff.");
  expect(await screen.findByText("Requested")).toBeTruthy();
  expect((await screen.findByRole("alert")).textContent).toContain("The latest request status could not be loaded.");
  expect(api.submitService).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "Refresh request status" }));
  await waitFor(() => expect(screen.getByText("Acknowledged")).toBeTruthy());
  expect(screen.queryByRole("alert")).toBeNull();
  expect(api.history).toHaveBeenCalledTimes(3);
});
