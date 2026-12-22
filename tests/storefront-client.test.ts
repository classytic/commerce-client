import { afterEach, describe, expect, it, vi } from "vitest";
import {
  configureAuth,
  configureClient,
  isArcApiError,
} from "@classytic/arc-next/client";
import { createStorefrontClient } from "../src/storefront/client.js";
import type { GuestCheckoutInput } from "../src/storefront/types.js";

const body: GuestCheckoutInput = {
  lines: [{ productId: "507f1f77bcf86cd799439011", quantity: 2 }],
  customer: { name: "Buyer", phone: "01712345678" },
  shippingAddress: { line1: "Road 4", city: "Dhaka", country: "BD" },
};
const key = "checkout-stable-attempt-123456";
const fetcher = () =>
  vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ orderNumber: "ORD-1", accessToken: "guest-secret" }),
  );

afterEach(() => {
  configureAuth({ getToken: () => null, getOrgId: () => null });
  configureClient({ baseUrl: "", basePath: "/api/v1" });
});

describe("isolated storefront client", () => {
  it("ignores dashboard routing, authorization and cookies", async () => {
    configureAuth({
      getToken: () => "dashboard-secret",
      getOrgId: () => "another-store",
    });
    configureClient({
      baseUrl: "https://dashboard.invalid",
      basePath: "/private",
      internalApiKey: "internal-secret",
    });
    const fetch = fetcher();
    const options = {
      apiUrl: "https://shop-api.test/custom/v2/",
      store: "store-alpha",
      fetch,
    };
    const client = createStorefrontClient(options);
    options.store = "store-beta";
    await client.profile();
    await client.products({
      limit: 3,
      after: "cursor",
      category: "mugs",
      q: "blue mug",
    });
    expect(fetch.mock.calls[0]?.[0]).toBe(
      "https://shop-api.test/custom/v2/stores/store-alpha",
    );
    const requestUrl = new URL(fetch.mock.calls[1]![0]);
    expect(requestUrl.pathname).toBe(
      "/custom/v2/storefront/store-alpha/products",
    );
    expect(Object.fromEntries(requestUrl.searchParams)).toEqual({
      limit: "3",
      after: "cursor",
      category: "mugs",
      q: "blue mug",
    });
    for (const [, init] of fetch.mock.calls) {
      const headers = new Headers(init.headers);
      expect(headers.has("authorization")).toBe(false);
      expect(headers.has("x-organization-id")).toBe(false);
      expect(headers.has("x-internal-api-key")).toBe(false);
      expect(init.credentials).toBe("omit");
    }
    expect("create" in client).toBe(false);
  });

  it("asks for any of several categories, and never reads an empty list as every product", async () => {
    const fetch = fetcher();
    const client = createStorefrontClient({
      apiUrl: "https://api.test/api/v1",
      store: "store-alpha",
      fetch,
    });
    await client.products({ category: ["kids-dresses", "soft-toys"] });
    expect(new URL(fetch.mock.calls[0]![0]).searchParams.get("category")).toBe(
      "kids-dresses,soft-toys",
    );
    expect(() => client.products({ category: [] })).toThrow(
      "at least one category",
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("serializes public filters, including false and zero, through Arc Next", async () => {
    const fetch = fetcher();
    const client = createStorefrontClient({
      apiUrl: "https://api.test/api/v1",
      store: "store-alpha",
      fetch,
    });
    await client.products({
      tag: "summer",
      collection: "featured",
      onSale: false,
      minPrice: 0,
      maxPrice: 1000,
      sort: "price-asc",
      after: "opaque-cursor",
    });
    expect(
      Object.fromEntries(new URL(fetch.mock.calls[0]![0]).searchParams),
    ).toEqual({
      tag: "summer",
      collection: "featured",
      onSale: "false",
      minPrice: "0",
      maxPrice: "1000",
      sort: "price-asc",
      after: "opaque-cursor",
    });
  });

  it("preserves the checkout key and body across retries", async () => {
    const fetch = fetcher();
    const client = createStorefrontClient({
      apiUrl: "https://api.test/api/v1",
      store: "store-alpha",
      fetch,
    });
    await client.checkout(body, { idempotencyKey: key });
    await client.checkout(body, { idempotencyKey: key });
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetch.mock.calls) {
      expect(url).toBe("https://api.test/api/v1/storefront/store-alpha/orders");
      expect(new Headers(init.headers).get("idempotency-key")).toBe(key);
      expect(JSON.parse(String(init.body))).toEqual(body);
    }
    expect(() => client.checkout(body, { idempotencyKey: "" })).toThrow(
      /idempotencyKey/,
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [, init] of fetch.mock.calls)
      expect(new Headers(init.headers).has("x-shopper-token")).toBe(false);
    await client.checkout(body, {
      idempotencyKey: key,
      shopperToken: "shopper-access",
    });
    expect(
      new Headers(fetch.mock.calls[2]![1].headers).get("x-shopper-token"),
    ).toBe("shopper-access");
  });

  it("keeps order access in its header with no-store caching", async () => {
    const fetch = fetcher();
    const client = createStorefrontClient({
      apiUrl: "https://api.test/api/v1",
      store: "store-alpha",
      fetch,
    });
    await client.orderStatus({
      orderNumber: "ORD-1",
      accessToken: "guest-secret",
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).not.toContain("guest-secret");
    expect(new Headers(init.headers).get("x-order-access")).toBe(
      "guest-secret",
    );
    expect(init.cache).toBe("no-store");
  });

  it("reads reviews in public and leaves one with the order's own access", async () => {
    const fetch = fetcher();
    const client = createStorefrontClient({ apiUrl: "https://api.test/api/v1", store: "store-alpha", fetch });
    await client.reviews({ limit: 6, after: "cursor" });
    await client.rating();
    const input = { purchase: { type: "order" as const, ref: "ORD-1" }, rating: 5, name: "Rahim" };
    await client.submitReview(input, { accessToken: "guest-secret", idempotencyKey: "review-key-0000001" });
    expect(fetch.mock.calls.map(([url]) => String(url).replace("https://api.test/api/v1/storefront/store-alpha", ""))).toEqual([
      "/reviews?limit=6&after=cursor", "/reviews/summary", "/reviews",
    ]);
    const init = fetch.mock.calls[2]![1];
    expect(JSON.parse(init.body as string)).toEqual(input);
    expect(new Headers(init.headers).get("x-order-access")).toBe("guest-secret");
    expect(new Headers(init.headers).get("idempotency-key")).toBe("review-key-0000001");
    expect(() => client.submitReview(input, { accessToken: "guest-secret", idempotencyKey: " " })).toThrow("idempotencyKey");
    await client.purchaseReview(input.purchase, { accessToken: "guest-secret" });
    const [url, asked] = fetch.mock.calls[3]!;
    expect(String(url)).toMatch(/\/store-alpha\/reviews\/purchase\?type=order&ref=ORD-1$/);
    expect(new Headers(asked.headers).get("x-order-access")).toBe("guest-secret");
  });

  it("reports a sale with its access token and no amount", async () => {
    const fetch = fetcher();
    const client = createStorefrontClient({ apiUrl: "https://api.test/api/v1", store: "store-alpha", fetch });
    const input = { purchase: { type: "order" as const, ref: "ORD-1" }, fbp: "fb.1.1.2" };
    await client.tracking();
    await client.reportConversion(input, { accessToken: "guest-secret" });
    expect(fetch.mock.calls.map(([url]) => String(url).split("/store-alpha")[1])).toEqual(["/tracking", "/conversions"]);
    const init = fetch.mock.calls[1]![1];
    expect(JSON.parse(init.body as string)).toEqual(input);
    expect(new Headers(init.headers).get("x-order-access")).toBe("guest-secret");
  });

  it("preserves canonical server errors through Arc Next", async () => {
    const controller = new AbortController();
    const fetch = fetcher();
    fetch.mockResolvedValueOnce(
      Response.json(
        { code: "store.not_found", message: "Store not found" },
        { status: 404 },
      ),
    );
    const client = createStorefrontClient({
      apiUrl: "https://api.test/api/v1",
      store: "missing-store",
      fetch,
    });
    const error = await client
      .profile({ signal: controller.signal })
      .catch((failure: unknown) => failure);
    expect(isArcApiError(error)).toBe(true);
    if (!isArcApiError(error)) throw new Error("Expected ArcApiError");
    expect(error.status).toBe(404);
    expect(error.code).toBe("store.not_found");
    expect(fetch.mock.calls[0]?.[1].signal).toBeInstanceOf(AbortSignal);
  });

  it("cancels an in-flight request through the caller signal", async () => {
    const controller = new AbortController();
    const fetch = vi.fn(
      async (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Canceled", "AbortError")),
            { once: true },
          );
        }),
    );
    const client = createStorefrontClient({
      apiUrl: "https://api.test/api/v1",
      store: "store-alpha",
      fetch,
    });
    const canceled = expect(
      client.profile({ signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    controller.abort();
    await canceled;
  });

  it("rejects unsafe configuration and path traversal before a request", () => {
    for (const apiUrl of [
      "file:///tmp/api",
      "https://user:secret@api.test",
      "https://api.test?token=secret",
      "https://api.test/#fragment",
    ]) {
      expect(() =>
        createStorefrontClient({ apiUrl, store: "store-alpha" }),
      ).toThrow();
    }
    expect(() =>
      createStorefrontClient({
        apiUrl: "https://api.test",
        store: "../other-store",
      }),
    ).toThrow();
    const fetch = fetcher();
    const client = createStorefrontClient({
      apiUrl: "https://api.test",
      store: "store-alpha",
      fetch,
    });
    expect(() => client.product("..")).toThrow();
    expect(() =>
      client.orderStatus({ orderNumber: "..", accessToken: "token" }),
    ).toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});

it("pins shopper order history to the store bearer and keeps its pagination envelope", async () => {
  configureAuth({ getToken: () => "staff", getOrgId: () => "another-store" });
  configureClient({
    baseUrl: "https://dashboard.invalid",
    internalApiKey: "secret",
  });
  const page = {
    method: "offset",
    data: [
      {
        orderNumber: "A-12",
        createdAt: "2026-01-02T00:00:00Z",
        status: "confirmed",
        total: 1250,
      },
    ],
    page: 2,
    limit: 10,
    pages: 2,
    total: 11,
    hasNext: false,
    hasPrev: true,
    countedAt: "2026-01-02T00:01:00Z",
    totalIsEstimate: false,
  };
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json(page),
  );
  const client = createStorefrontClient({
    store: "alpha",
    apiUrl: "https://shop.test/api/v1",
    fetch,
  });
  expect(() => client.myOrders({ shopperToken: " " })).toThrow();
  expect(() =>
    client.myOrders({ shopperToken: "shopper", page: 10001 }),
  ).toThrow();
  expect(await client.myOrders({ shopperToken: "shopper", page: 2 })).toEqual(
    page,
  );
  expect(fetch).toHaveBeenCalledOnce();
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe(
    "https://shop.test/api/v1/storefront/alpha/me/orders?page=2",
  );
  expect(init.credentials).toBe("omit");
  expect(init.cache).toBe("no-store");
  const headers = new Headers(init.headers);
  expect(headers.get("authorization")).toBe("Bearer shopper");
  for (const name of [
    "x-organization-id",
    "x-api-key",
    "x-internal-api-key",
    "x-shopper-token",
    "cookie",
  ])
    expect(headers.has(name)).toBe(false);
});
