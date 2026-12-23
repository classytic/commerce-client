import type { Money } from "@classytic/primitives/money";
import type { Address, ContactAddress } from "@classytic/primitives/address";
import type {
  StorefrontOrder,
  StorefrontProduct,
} from "../storefront/types.js";
import type { ProductCategorySlug } from "../catalog/product-categories.js";

export interface ProductInput {
  metadata?: Record<string, unknown>;
  customSizing?: import("../storefront/types.js").CustomSizingConfig | null;
  inventory?: { stockTracked: boolean };
  name: string;
  slug: string;
  productType: "physical";
  status: "draft" | "active" | "archived";
  description?: string;
  /** A slug of Brihot's list; an unknown one is refused. A string is allowed so an older client can send a newer category. */
  categorySlug?: ProductCategorySlug | (string & {});
  tags?: string[];
  collections?: string[];
  images?: StorefrontProduct["images"];
  defaultMonetization: {
    type: "one_time";
    pricing: { basePrice: Money; currency: string; compareAtPrice?: Money };
  };
  variationAttributes?: Array<{
    code: string;
    name: string;
    values: Array<{ code: string; label: string }>;
  }>;
  variantExclusions?: Array<Record<string, string>>;
  variants?: Array<{
    /** Existing server-owned stock identity; preserve when editing a variant. */
    imageId?: string | null;
    customSizing?: boolean;
    skuRef?: string;
    sku: string;
    attributes: Record<string, string>;
    priceModifier: number;
    isActive: boolean;
  }>;
}
export interface MerchantProduct extends ProductInput {
  stock?: ProductStock;
  _id: string;
  updatedAt: string;
}
export interface MerchantCategory {
  _id: string;
  slug: string;
  name: string;
  parent: string | null;
  parentPath?: string;
  displayOrder: number;
  isActive: boolean;
  productCount: number;
  /** Names by language. */
  labels: { en: string; [language: string]: string };
  /** What the group is for. */
  sells: "product" | "service" | "any";
  /** Its services must show a price: a price on request is refused. */
  statesPrices?: true;
}
export interface MerchantCategoryTree extends MerchantCategory {
  children: MerchantCategoryTree[];
  totalProductCount: number;
}
export interface CollectionInput {
  name: string;
  /** Omit to derive from the name. Permanent after creation. */
  slug?: string;
  description?: string;
  image?: { url: string; alt?: string } | null;
  isActive?: boolean;
  featured?: boolean;
  displayOrder?: number;
}
export type CollectionUpdate = Partial<Omit<CollectionInput, "slug">>;
export interface MerchantCollection extends CollectionInput {
  _id: string;
  /** Pass the version read by the editor to collections.update({ version }). */
  __v: number;
  slug: string;
}
/** A review as its store reads it: hidden ones too, with the platform's reason. */
export interface MerchantReview {
  _id: string;
  rating: number;
  raterName?: string;
  body?: string;
  status: "pending" | "published" | "flagged" | "hidden" | "rejected";
  moderationNote?: string;
  createdAt: string;
  /** `order` with its order number, or `booking` with its id. */
  sourceType?: string;
  sourceId?: string;
  metadata?: { purchase?: { type: string; items: string[]; more: number } };
  response?: { body: string; respondedAt: string };
}
export interface MerchantOrder extends Omit<StorefrontOrder, "paymentState" | "lines"> {
  _id: string;
  /** Who placed it: the buyer, or the member who sold it at the counter. */
  actorRef?: string;
  actorKind?: string;
  channel?: string;
  customerId?: string;
  customerSnapshot?: { name: string; phone?: string; email?: string };
  shippingAddress?: ContactAddress;
  lines: Array<{
    lineId: string;
    quantity: number;
    snapshot: {
      name?: string;
      sku?: string;
      variantLabel?: string;
      image?: string;
      metadata?: {
        customSizing?: import("../storefront/types.js").CustomSizingSnapshot;
      };
    };
    unitPrice?: Money;
    lineTotal?: Money;
  }>;
  paymentState?: { chargeStatus: string; totalCharged?: Money; totalRefunded?: Money };
}
export type OrderCommand =
  | { action: "confirm" | "start_processing" | "ship" | "deliver" }
  | { action: "cancel"; reason: string };
export interface StoreSettings {
  version: number | null;
  currency: string;
  deliveryChargeMinor: number;
}
export interface MerchantMedia {
  _id: string;
  folder: string;
  size: number;
  title?: string;
  alt?: string;
  createdAt?: string;
  url: string;
  filename: string;
  mimeType?: string;
  width?: number;
  height?: number;
  variants?: Array<{
    name: string;
    url: string;
    width: number;
    height: number;
    mimeType: string;
    size: number;
  }>;
}

export interface IntegrationProvider {
  service: string;
  provider: string;
  label: string;
  oauth: boolean;
  credentialFields: Array<{
    name: string;
    label: string;
    type: "text" | "password" | "number" | "boolean" | "select";
    required: boolean;
    secret?: boolean;
    placeholder?: string;
    help?: string;
    options?: Array<{ label: string; value: string }>;
  }>;
}
export interface MerchantIntegration {
  _id: string;
  service: string;
  provider: string;
  label?: string;
  enabled: boolean;
  status: "connected" | "disabled" | "error";
  config: Record<string, unknown>;
  secretsSet: Record<string, boolean>;
  lastTestedAt?: string | null;
  lastTestStatus?: "ok" | "failed" | "skipped";
}
export interface NotificationDelivery {
  _id: string;
  timestamp: string;
  event: string;
  channels?: string[];
  status: "delivered" | "partial" | "failed" | "skipped";
  subject?: { sourceModel: string; sourceId: string };
}
export interface MerchantApiKey {
  id: string;
  kind: "user" | "service";
  name: string;
  prefix: string;
  ownerId: string;
  scopes: string[];
  status: "active" | "expired" | "revoked";
  expiresAt: string | null;
  lastUsedAt: string | null;
  ceilingRole: string | null;
}
export interface ApiKeyOptions {
  scopes: Array<{ scope: string; requires: string[]; grantable: boolean }>;
  ceilingRoles: Array<{ role: string; scopes: string[] }>;
  can: {
    own: boolean;
    createService: boolean;
    readBranch: boolean;
    updateService: boolean;
    deleteOthers: boolean;
  };
  lifetime: {
    defaultDays: number;
    maxDays: number;
    allowNeverExpires?: boolean;
  };
}
export interface ApiKeyInput {
  kind: "user" | "service";
  name: string;
  scopes: string[];
  /** Null explicitly requests a key that does not expire. */
  expiresInDays: number | null;
  ceilingRole?: string;
}
export interface IssuedApiKey {
  key: string;
  record: MerchantApiKey;
}

/** Inclusive start and exclusive end as ISO timestamps, at most 92 days apart. */
export interface AnalyticsWindow {
  from: string;
  to: string;
}
/**
 * The server's sales figures, integer minor units: `salesNet` EXCLUDES VAT, `salesGross` is what the
 * goods were charged (VAT included), `salesTax` the VAT; delivery is outside all three. A sale is
 * every order but a draft or a canceled one; refunds are their own figure.
 */
export interface MerchantOverview {
  summary: {
    orderCount: number;
    salesGross: number;
    salesTax: number;
    salesNet: number;
    refundedNet: number;
    netAfterRefunds: number;
    /** `salesNet / orderCount`, rounded. */
    averageOrderNet: number;
    uniqueCustomers: number;
    pendingOrders: number;
    pendingNet: number;
    fulfilledOrders: number;
    fulfilledNet: number;
    canceledOrders: number;
    /** What the canceled orders would have charged; not a sale. */
    canceledGross: number;
  };
  statuses: Array<{
    status: string;
    orderCount: number;
    salesGross: number;
    salesNet: number;
  }>;
}

export interface ProductStock {
  productId: string;
  tracked: boolean;
  items: Array<{
    variantSku?: string;
    attributes: Record<string, string>;
    quantity: number;
  }>;
}
export interface StockCountInput {
  variantSku?: string;
  quantity: number;
  expectedQuantity: number;
}
export type StoreMode = "products" | "bookings" | "both";
export interface StoreCapabilities {
  mode: StoreMode;
  available: { products: boolean; bookings: boolean };
  version: number | null;
}
export interface StoreCapabilitiesUpdate {
  mode: StoreMode;
  expectedVersion: number | null;
}
export type {
  PromotionInput,
  MerchantPromotion,
  PromotionConfiguration,
  PromotionAction,
} from "../promotions/types.js";

export interface StoreNotificationSettings {
  newOrderEmailEnabled: boolean;
  recipientEmail: string | null;
  version: number | null;
}
