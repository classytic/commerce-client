import { expect, it, vi } from "vitest";
import { createMerchantClient } from "../src/merchant/client.js";

const id = "64b000000000000000000001";

it("lists a store's reviews newest first, those without a reply on request, and answers one", async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ data: [] }));
  const { reviews } = createMerchantClient({ apiUrl: "https://api.test/api/v1", token: "merchant-secret", organizationId: "store-a", fetch });
  await reviews.list({ page: 2, limit: 20 });
  await reviews.list({ limit: 4, unanswered: true });
  await reviews.respond(id, "Thank you");
  const [all, waiting, answer] = fetch.mock.calls.map(([url]) => new URL(url));
  expect(Object.fromEntries(all!.searchParams)).toEqual({ sort: "-createdAt", page: "2", limit: "20" });
  expect(Object.fromEntries(waiting!.searchParams)).toEqual({ sort: "-createdAt", page: "1", limit: "4", "response[exists]": "false", "status[ne]": "hidden" });
  expect(answer!.pathname).toBe(`/api/v1/reviews/${id}/action`);
  expect(JSON.parse(String(fetch.mock.calls[2]![1].body))).toEqual({ action: "respond", body: "Thank you" });
  expect(() => reviews.respond("../orders", "x")).toThrow("review ID");
});
