import { expect, it, vi } from "vitest";
import { createStorefrontClient } from "../src/storefront/client.js";

it("reads a store's shop info anonymously from its storefront mount", async () => {
  const info = {
    name: "Rupa Beauty", logoUrl: "", phone: "+8801700000000", email: "", address: "Road 8, Dhaka",
    about: "Bridal makeup", socialLinks: [{ label: "Facebook", url: "https://facebook.com/rupa" }],
  };
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json(info));
  const client = createStorefrontClient({ apiUrl: "https://api.test/api/v1", store: "rupa-beauty", fetch });
  expect(await client.shopInfo()).toEqual(info);
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe("https://api.test/api/v1/storefront/rupa-beauty/shop-info");
  expect(init.method ?? "GET").toBe("GET");
  expect(new Headers(init.headers).get("authorization")).toBeNull();
});
