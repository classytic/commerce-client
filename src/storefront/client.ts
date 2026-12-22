import { productParams } from "./product-params.js";
import type {
  DeliveryRegion,
  DeliveryQuote,
  DeliveryQuoteInput,
} from "../delivery/types.js";
import { BaseApi } from "@classytic/arc-next/api";
import { createStorefrontBookings } from "../bookings/storefront.js";
import type {
  StorefrontCollection,
  StorefrontCollectionQuery,
  StorefrontCollectionPage,
  GuestCheckoutInput,
  GuestCheckoutOptions,
  GuestCheckoutResult,
  GuestOrderAccess,
  ShopperOrderPage,
  StorefrontCategory,
  StorefrontOrder,
  StorefrontProduct,
  StorefrontProductPage,
  StorefrontProductQuery,
  StorefrontProfile,
  StorefrontShopInfo,
  StorefrontQuoteOptions,
  StorefrontConversion,
  StorefrontConversionInput,
  StorefrontPurchaseReview,
  StorefrontTracking,
  StorefrontRating,
  StorefrontReview,
  StorefrontReviewAccess,
  StorefrontReviewInput,
  StorefrontReviewPage,
  StorefrontRequestOptions,
} from "./types.js";

/** The header a signed-in shopper's token travels in; the platform `Authorization` stays unused. */
export const SHOPPER_TOKEN_HEADER = "X-Shopper-Token";

import {
  createStorefrontTransport,
  type StorefrontClientOptions,
} from "../transport/storefront.js";
export type { StorefrontClientOptions } from "../transport/storefront.js";

function segment(value: string): string {
  if (!value || value === "." || value === "..")
    throw new Error("A nonempty resource identifier is required.");
  return encodeURIComponent(value);
}

/** Build an isolated guest client; never inherit dashboard credentials or global routing. */
export function createStorefrontClient(options: StorefrontClientOptions) {
  const store = options.store;
  const client = createStorefrontTransport(options);
  // The full mount belongs to apiUrl; an explicit empty basePath prevents global overrides.
  const config = { client, basePath: "", readAuth: "omit" as const };
  const catalog = new BaseApi(`storefront/${segment(store)}`, config);
  const profiles = new BaseApi("stores", config);
  return {
    bookings: createStorefrontBookings(catalog),
    profile: (request: StorefrontRequestOptions = {}) =>
      profiles.invokeRoute<StorefrontProfile>({
        method: "GET",
        path: `/${segment(store)}`,
        options: request,
      }),
    /** Contact and receipt details; a 404 for a store that is not active. */
    shopInfo: (request: StorefrontRequestOptions = {}) =>
      catalog.invokeRoute<StorefrontShopInfo>({
        method: "GET",
        path: "/shop-info",
        options: request,
      }),
    products: (
      query: StorefrontProductQuery = {},
      request: StorefrontRequestOptions = {},
    ) =>
      catalog.invokeRoute<StorefrontProductPage>({
        method: "GET",
        path: "/products",
        params: productParams(query),
        options: request,
      }),
    product: (slug: string, request: StorefrontRequestOptions = {}) =>
      catalog.invokeRoute<StorefrontProduct>({
        method: "GET",
        path: `/products/${segment(slug)}`,
        options: request,
      }),
    collections: (
      query: StorefrontCollectionQuery = {},
      request: StorefrontRequestOptions = {},
    ) =>
      catalog.invokeRoute<StorefrontCollectionPage>({
        method: "GET",
        path: "/collections",
        params: { ...query },
        options: request,
      }),
    collection: (slug: string, request: StorefrontRequestOptions = {}) =>
      catalog.invokeRoute<StorefrontCollection>({
        method: "GET",
        path: `/collections/${segment(slug)}`,
        options: request,
      }),
    categories: async (request: StorefrontRequestOptions = {}) => {
      const result = await catalog.invokeRoute<{ data: StorefrontCategory[] }>({
        method: "GET",
        path: "/categories",
        options: request,
      });
      return result.data;
    },
    /** Regions under `parent` (omitted = the top level); `requiresRegion` = a quote needs one. */
    deliveryRegions: (
      parent?: string,
      request: StorefrontRequestOptions = {},
    ) =>
      catalog.invokeRoute<{ requiresRegion: boolean; data: DeliveryRegion[] }>({
        method: "GET",
        path: "/delivery/regions",
        ...(parent === undefined ? {} : { params: { parent } }),
        options: { cache: "no-store", ...request },
      }),
    quoteDelivery: (
      input: DeliveryQuoteInput,
      request: StorefrontQuoteOptions = {},
    ) =>
      catalog.invokeRoute<DeliveryQuote>({
        method: "POST",
        path: "/orders/quote",
        data: input,
        options: {
          signal: request.signal,
          cache: "no-store",
          ...(request.shopperToken
            ? {
                headerOptions: { [SHOPPER_TOKEN_HEADER]: request.shopperToken },
              }
            : {}),
        },
      }),
    checkout: (input: GuestCheckoutInput, request: GuestCheckoutOptions) => {
      if (!request?.idempotencyKey?.trim())
        throw new Error("idempotencyKey is required; preserve it for retries.");
      return catalog.invokeRoute<GuestCheckoutResult>({
        method: "POST",
        path: "/orders",
        data: input,
        options: {
          signal: request.signal,
          cache: "no-store",
          headerOptions: {
            "Idempotency-Key": request.idempotencyKey,
            ...(request.shopperToken
              ? { [SHOPPER_TOKEN_HEADER]: request.shopperToken }
              : {}),
          },
        },
      });
    },
    myOrders: ({
      shopperToken,
      page = 1,
      signal,
    }: StorefrontRequestOptions & {
      shopperToken: string;
      page?: number;
    }) => {
      if (!shopperToken || /\s/.test(shopperToken))
        throw new Error("A shopper token is required.");
      if (!Number.isInteger(page) || page < 1 || page > 10000)
        throw new RangeError("An order page must be between 1 and 10000.");
      return catalog.invokeRoute<ShopperOrderPage>({
        path: "/me/orders",
        params: { page },
        token: shopperToken,
        organizationId: null,
        options: { auth: "inherit", cache: "no-store", signal },
      });
    },
    orderStatus: (
      access: GuestOrderAccess,
      request: StorefrontRequestOptions = {},
    ) =>
      catalog.invokeRoute<StorefrontOrder>({
        method: "GET",
        path: `/orders/${segment(access.orderNumber)}/status`,
        options: {
          signal: request.signal,
          cache: "no-store",
          headerOptions: { "x-order-access": access.accessToken },
        },
      }),
    /** The store's ad pixels, `null` when it has none. Load one only after the shopper agreed for this store. */
    tracking: (request: StorefrontRequestOptions = {}) =>
      catalog.invokeRoute<StorefrontTracking>({
        method: "GET",
        path: "/tracking",
        options: request,
      }),
    /**
     * Report an order or booking to the store's pixel, after the shopper agreed. Fire the returned event in the
     * browser with its `eventId`, so Meta counts the sale once. `null`: nothing to report.
     */
    reportConversion: (
      input: StorefrontConversionInput,
      access: { accessToken: string; signal?: AbortSignal },
    ) =>
      catalog.invokeRoute<StorefrontConversion>({
        method: "POST",
        path: "/conversions",
        data: input,
        options: {
          signal: access.signal,
          cache: "no-store",
          headerOptions: { "x-order-access": access.accessToken },
        },
      }),
    /** The rating and a page of what customers wrote, newest first; `after` is the last page's `next`. */
    reviews: (
      query: { limit?: number; after?: string } = {},
      request: StorefrontRequestOptions = {},
    ) =>
      catalog.invokeRoute<StorefrontReviewPage>({
        method: "GET",
        path: "/reviews",
        params: { ...query },
        options: request,
      }),
    rating: (request: StorefrontRequestOptions = {}) =>
      catalog.invokeRoute<StorefrontRating>({
        method: "GET",
        path: "/reviews/summary",
        options: request,
      }),
    /** Whether this order or booking can be reviewed, and what was already written; for its status page. */
    purchaseReview: (
      purchase: StorefrontReviewInput["purchase"],
      access: { accessToken: string; signal?: AbortSignal },
    ) =>
      catalog.invokeRoute<StorefrontPurchaseReview>({
        method: "GET",
        path: "/reviews/purchase",
        params: { ...purchase },
        options: {
          signal: access.signal,
          cache: "no-store",
          headerOptions: { "x-order-access": access.accessToken },
        },
      }),
    /** One review per completed order or booking, proven by the access token of its status page. */
    submitReview: (
      input: StorefrontReviewInput,
      access: StorefrontReviewAccess,
    ) => {
      if (!access?.idempotencyKey?.trim())
        throw new Error("idempotencyKey is required; preserve it for retries.");
      return catalog.invokeRoute<StorefrontReview>({
        method: "POST",
        path: "/reviews",
        data: input,
        options: {
          signal: access.signal,
          cache: "no-store",
          headerOptions: {
            "Idempotency-Key": access.idempotencyKey,
            "x-order-access": access.accessToken,
          },
        },
      });
    },
  };
}

export type StorefrontClient = ReturnType<typeof createStorefrontClient>;
