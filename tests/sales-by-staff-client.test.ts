/**
 * The merchant's sales-by-staff read: `analytics.salesByStaff(window)` sends the placed-at window the server's
 * `salesByStaffQuerySchema` admits and returns its rows; a window the schema refuses (inverted, over 92 days) is
 * refused before any request.
 */
import { expect, it, vi } from "vitest";
import type { SalesByStaffRow } from "@classytic/validation/attribution";
import { createMerchantClient } from "../src/merchant/client.js";

const rows: SalesByStaffRow[] = [
  {
    memberRef: "member-a",
    orders: 3,
    salesValueMinor: 450_000,
    allocatedMinor: 300_000,
    servicesPerformed: 2,
    servicesValueMinor: 120_000,
    currency: "BDT",
  },
  {
    memberRef: null,
    orders: 0,
    salesValueMinor: 50_000,
    allocatedMinor: 50_000,
    servicesPerformed: 0,
    servicesValueMinor: 0,
    currency: "BDT",
  },
];

it("reads sales by staff for a placed-at window, scoped to the store, and refuses a window the server would", async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ rows }),
  );
  const client = createMerchantClient({
    apiUrl: "https://api.test/api/v1",
    token: "merchant-secret",
    organizationId: "store-a",
    fetch,
  });
  const window = {
    "placedAt[gte]": "2026-12-01T00:00:00+06:00",
    "placedAt[lt]": "2026-12-14T00:00:00+06:00",
  };
  const answer = await client.analytics.salesByStaff(window);
  expect(answer.rows).toEqual(rows);
  const [url, init] = fetch.mock.calls[0]!;
  const parsed = new URL(url);
  expect(parsed.pathname).toBe("/api/v1/orders/aggregations/salesByStaff");
  expect(parsed.searchParams.get("placedAt[gte]")).toBe(
    window["placedAt[gte]"],
  );
  expect(parsed.searchParams.get("placedAt[lt]")).toBe(window["placedAt[lt]"]);
  expect(new Headers(init.headers).get("x-organization-id")).toBe("store-a");
  await expect(
    client.analytics.salesByStaff({
      "placedAt[gte]": "2026-12-14T00:00:00+06:00",
      "placedAt[lt]": "2026-12-01T00:00:00+06:00",
    }),
  ).rejects.toThrow();
  await expect(
    client.analytics.salesByStaff({
      "placedAt[gte]": "2026-01-01T00:00:00+06:00",
      "placedAt[lt]": "2026-12-01T00:00:00+06:00",
    }),
  ).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});
