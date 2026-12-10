import { expect, it, vi } from "vitest";
import { createMerchantClient } from "../src/merchant/client.js";
import { createMerchantQueries } from "../src/query/merchant.js";

it("captures promotion tenant identity, sends stable keys and edit versions, and keeps configuration under its cache root", async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    requests.push({ url, init });
    return Response.json({});
  });
  const client = createMerchantClient({
    apiUrl: "https://api.example.test/api/v1",
    token: "owner-token",
    organizationId: "store-a",
    fetch,
  });
  const id = "000000000000000000000001";
  const data = {
    name: "Welcome",
    code: "WELCOME10",
    discountMode: "percentage" as const,
    discountAmount: 10,
    minimumAmount: 0,
    usageLimit: 100,
    applicableProductIds: [],
    applicableCategories: [],
  };
  await client.promotions.create({
    data,
    options: { idempotencyKey: "promotion-create-attempt-1" },
  });
  await client.promotions.update({ id, data, version: 3 });
  await client.promotions.configuration(id);
  await client.promotions.transition(id, "activate");
  await client.planUsage.current();
  expect(
    requests.map((row) => [new URL(row.url).pathname, row.init.method]),
  ).toEqual([
    ["/api/v1/discount-codes", "POST"],
    [`/api/v1/discount-codes/${id}`, "PATCH"],
    [`/api/v1/discount-codes/${id}/configuration`, "GET"],
    [`/api/v1/discount-codes/${id}/action`, "POST"],
    ["/api/v1/plan-usage/", "GET"],
  ]);
  expect(new Headers(requests[0]!.init.headers).get("idempotency-key")).toBe(
    "promotion-create-attempt-1",
  );
  expect(new Headers(requests[1]!.init.headers).get("if-match")).toBe('"3"');
  for (const row of requests) {
    expect(new Headers(row.init.headers).get("x-organization-id")).toBe(
      "store-a",
    );
    expect(new Headers(row.init.headers).get("authorization")).toBe(
      "Bearer owner-token",
    );
    expect(row.init.credentials).toBe("omit");
  }
  const queries = createMerchantQueries(client, "owner-session");
  expect(
    queries.promotions
      .route(`/${id}/configuration`)
      .queryKey.slice(0, queries.promotions.keys.all.length),
  ).toEqual(queries.promotions.keys.all);
  expect(JSON.stringify(queries.promotions.keys.all)).not.toContain(
    "owner-token",
  );
  expect(() => client.promotions.configuration("..")).toThrow();
});
