import { expect, it, vi } from "vitest";
import { createMerchantClient } from "../src/merchant/client.js";
it("reads and updates versioned notification preferences within the captured store", async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({
      newOrderEmailEnabled: true,
      recipientEmail: "owner@example.test",
      version: 2,
    }),
  );
  const client = createMerchantClient({
    apiUrl: "https://api.example.test/api/v1",
    token: "fixture-token",
    organizationId: "store-a",
    fetch,
  });
  const data = {
    newOrderEmailEnabled: true,
    recipientEmail: "owner@example.test",
    expectedVersion: 1,
  };
  await client.notifications.settings();
  await client.notifications.updateSettings(data);
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const call of fetch.mock.calls) {
    expect(String(call[0])).toBe(
      "https://api.example.test/api/v1/stores/notifications/current",
    );
    const headers = new Headers(call[1].headers);
    expect(headers.get("authorization")).toBe("Bearer fixture-token");
    expect(headers.get("x-organization-id")).toBe("store-a");
  }
  expect(fetch.mock.calls[1]![1].method).toBe("PATCH");
  expect(JSON.parse(String(fetch.mock.calls[1]![1].body))).toEqual(data);
});
