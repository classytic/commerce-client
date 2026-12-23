import type { ProductCategorySlug } from "../catalog/product-categories.js";
export interface CustomSizingConfig {
  unit: "in" | "cm";
  fields: Array<{
    code: string;
    label: string;
    required: boolean;
    min: number;
    max: number;
  }>;
}
export interface CustomSizingInput {
  measurements: Record<string, number>;
  note?: string;
}
export interface CustomSizingSnapshot {
  unit: "in" | "cm";
  measurements: Array<{ code: string; label: string; value: number }>;
  note?: string;
}
import type { Address } from "@classytic/primitives/address";
import type { OffsetPaginationResult } from "@classytic/repo-core/pagination";
import type { Money } from "@classytic/primitives/money";

/** Public wire projections; merchant-only catalog and buyer fields are absent. */
export interface StorefrontProduct {
  customSizing?: CustomSizingConfig;
  stock?: {
    tracked: boolean;
    quantity?: number;
    variants?: Array<{ sku?: string; quantity: number }>;
  };
  id: string;
  name: string;
  slug: string;
  description?: string;
  categorySlug?: string;
  tags?: string[];
  collections?: string[];
  onSale?: boolean;
  images?: Array<{
    id?: string;
    url: string;
    alt?: string;
    order?: number;
    isFeatured?: boolean;
    variants?: { thumbnail?: string; medium?: string };
  }>;
  monetization?: { type: "one_time"; basePrice: Money; compareAtPrice?: Money };
  variants?: Array<{
    imageId?: string | null;
    customSizing?: boolean;
    sku: string;
    attributes: Record<string, string>;
    priceModifier: number;
  }>;
}

export interface StorefrontCategory {
  id: string;
  name: string;
  slug: string;
  parent?: string | null;
  parentPath?: string;
  description?: string;
  image?: { url: string; alt?: string } | null;
  bannerImage?: { url: string; alt?: string } | null;
  displayOrder?: number;
  /** Names by language, when the platform owns the category list; `name` is then the English one. */
  labels?: { en: string; [language: string]: string };
  /** Public products and services under this category, its children included. Sent with a platform-owned list. */
  productCount?: number;
  /** `productCount` by product type (`physical`, `service`). */
  counts?: Record<string, number>;
}
export interface StorefrontCollection {
  id: string;
  slug: string;
  name: string;
  description?: string;
  image?: { url: string; alt?: string } | null;
  featured: boolean;
  displayOrder: number;
  /** Public products in it; leave a collection with none out of a menu. */
  productCount?: number;
}
export interface StorefrontCollectionQuery {
  limit?: number;
  /** Opaque cursor; retain the same featured filter between pages. */
  after?: string;
  featured?: boolean;
}
export interface StorefrontCollectionPage {
  data: StorefrontCollection[];
  next: string | null;
}
export interface StorefrontProductPage {
  data: StorefrontProduct[];
  next: string | null;
}
type CategoryFilter = ProductCategorySlug | (string & {});
export interface StorefrontProductQuery {
  limit?: number;
  /** Opaque cursor returned by the preceding page; keep filters and sort unchanged. */
  after?: string;
  /** One category or any of several (at most 20), each with the kinds under it. An empty list throws: it never means every product. */
  category?: CategoryFilter | readonly CategoryFilter[];
  q?: string;
  tag?: string;
  collection?: string;
  onSale?: boolean;
  /** Inclusive base-price bounds in the store currency's integer minor units. */
  minPrice?: number;
  maxPrice?: number;
  sort?: "newest" | "price-asc" | "price-desc";
}
export interface StorefrontProfile {
  organizationId: string;
  name: string;
  slug: string;
  status: "active";
  currency: string;
  deliveryChargeMinor: number;
}

/** A store's receipt and contact details (`storefront.profile`); its public directory page is the directory's. */
export interface StorefrontShopInfo {
  name: string;
  logoUrl: string;
  phone: string;
  email: string;
  address: string;
  about: string;
  socialLinks: Array<{ label: string; url: string }>;
  /** Why this store takes no new online orders or bookings now; absent = it does. */
  selling?: StorefrontClosed;
}

/** `reopensOn` is the business day (`YYYY-MM-DD`) a paused store opens by itself, absent when none is set. */
export type StorefrontClosed =
  | { state: "show_only" }
  | { state: "paused"; reopensOn?: string };

export interface GuestCheckoutInput {
  /** Code only; discount amounts are server-owned. */
  promoCode?: string;
  /** Opaque confirmation of the reviewed server quote; retain on retries. */
  quoteToken?: string;
  lines: Array<{
    productId: string;
    variantSku?: string;
    customSizing?: CustomSizingInput;
    quantity: number;
  }>;
  customer: { name: string; phone: string; email?: string };
  /** `region`: the destination's region code, as quoted. */
  shippingAddress: Address & { region?: string };
}

export interface StorefrontOrderLine {
  name: string;
  variantLabel?: string;
  image?: string;
  productSlug?: string;
  quantity: number;
  unitPrice: Money;
  lineTotal: Money;
}

export interface StorefrontParcel {
  sentAt?: string;
  deliveredAt?: string;
  returnedAt?: string;
  carrier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
}

export interface StorefrontOrder {
  orderNumber: string;
  status: string;
  fulfillmentStatus?: "unfulfilled" | "partial" | "fulfilled" | "returned";
  fulfillmentSummary?: {
    total: number;
    fulfilled: number;
    shipped: number;
    delivered: number;
    returned: number;
  };
  paymentTerm?: "prepaid" | "collect_on_delivery" | "on_account";
  /** Recorded captures/refunds only. No provider credentials or transaction references. */
  paymentState?: {
    chargeStatus: "none" | "partial" | "full" | "overcharged";
    refundStatus?: "none" | "partial" | "full" | "over_refunded";
    totalCharged: Money;
    totalRefunded: Money;
  };
  currency: string;
  totals: {
    subtotal: Money;
    discount: Money;
    tax: Money;
    shipping: Money;
    grandTotal: Money;
    taxBasis?: "inclusive" | "exclusive";
  };
  /** What was bought, as named and priced on the day. */
  lines?: StorefrontOrderLine[];
  confirmedAt?: string;
  canceledAt?: string;
  /** On a status read: each parcel's dates and tracking. */
  parcels?: StorefrontParcel[];
  createdAt: string;
  updatedAt: string;
}

/** Private order history, scoped to the shopper and store. */
export type ShopperOrderPage = OffsetPaginationResult<
  Pick<StorefrontOrder, "orderNumber" | "status" | "createdAt"> & {
    total: Money;
  },
  { totalIsEstimate: boolean; countedAt: string | null; warning?: string }
>;

export type GuestCheckoutResult = StorefrontOrder & { accessToken: string };
export interface GuestOrderAccess {
  orderNumber: string;
  accessToken: string;
}
export interface StorefrontRequestOptions {
  signal?: AbortSignal;
}
export interface GuestCheckoutOptions extends StorefrontRequestOptions {
  /** Create once per checkout attempt; preserve across retries and lost responses. */
  idempotencyKey: string;
  /** A signed-in shopper's access token (`shopper-login` `accessToken()`): the order is placed as their store party. */
  shopperToken?: string;
}

/** A delivery quote for a signed-in shopper prices what their checkout will. */
export interface StorefrontQuoteOptions extends StorefrontRequestOptions {
  shopperToken?: string;
}

/** A store's rating: `average` to one decimal, `null` with no review. */
export interface StorefrontRating {
  average: number | null;
  count: number;
  stars: Record<"1" | "2" | "3" | "4" | "5", number>;
}

export type ReviewedPurchaseType = "order" | "booking";

export interface StorefrontReview {
  id: string;
  /** The name the customer chose to show. */
  name: string | null;
  rating: number;
  text: string | null;
  createdAt: string;
  /** What was bought: up to three names, and how many `more`. */
  purchase: {
    type: ReviewedPurchaseType | null;
    items: string[];
    more: number;
  };
  /** The store's public answer. */
  reply: { text: string; at: string } | null;
}

export interface StorefrontReviewPage {
  summary: StorefrontRating;
  data: StorefrontReview[];
  next: string | null;
}

export interface StorefrontReviewInput {
  /** `ref`: the order number, or the booking id. */
  purchase: { type: ReviewedPurchaseType; ref: string };
  /** 1 to 5, whole. */
  rating: number;
  name: string;
  text?: string;
}

/** What the holder of a purchase's access token may do about its review. */
export interface StorefrontPurchaseReview {
  /** Delivered or checked out: it can be reviewed once. */
  finished: boolean;
  /** Already written; `shown` is false while the platform hides it. */
  review: (StorefrontReview & { shown: boolean }) | null;
}

export interface StorefrontReviewAccess {
  accessToken: string;
  /** 16 to 200 characters; the same key for a retry. */
  idempotencyKey: string;
  signal?: AbortSignal;
}

/** The store's own ad pixels and analytics; `null` for one it has not connected. */
export interface StorefrontTracking {
  meta: { pixelId: string } | null;
  tiktok: { pixelCode: string } | null;
  google: { measurementId: string } | null;
}

export interface StorefrontConversionInput {
  /** `ref`: the order number, or the booking id. */
  purchase: { type: "order" | "booking"; ref: string };
  /** Meta's `_fbp` and `_fbc` cookies. */
  fbp?: string;
  fbc?: string;
  /** TikTok's `ttclid` and `_ttp` cookies. */
  ttclid?: string;
  ttp?: string;
  sourceUrl?: string;
}

export interface StorefrontConversion {
  event: {
    name: string;
    eventId: string;
    params?: Record<string, unknown>;
  } | null;
}
