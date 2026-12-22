import {
  createMerchantTransport,
  type MerchantClientOptions,
} from "../transport/merchant.js";
export type { MerchantClientOptions } from "../transport/merchant.js";
export {
  uploadToStorage,
  type StorageUploadOptions,
  type StorageUploadTarget,
} from "../media/storage-upload.js";
import { createMerchantCatalog } from "./catalog.js";
import { createMerchantOrders } from "./orders.js";
import { createMerchantAnalytics } from "./analytics.js";
import { createMerchantSettings } from "./settings.js";
import { createMerchantReviews } from "./reviews.js";
import { createMerchantStock } from "./stock.js";
import { createMerchantCapabilities } from "./capabilities.js";
import { createMerchantDelivery } from "../delivery/merchant.js";
import { createMerchantCouriers } from "./couriers.js";
import { createMerchantAccess } from "./access.js";
import { createMerchantMedia } from "../media/merchant.js";
import { createMerchantPromotions } from "../promotions/merchant.js";
import { createMerchantPlanUsage } from "./plan-usage.js";
export type { CourierConfig, CustomerHistory } from "./couriers.js";
export type { PlanUsage, PlanUsageState } from "./plan-usage.js";

/** Capture one authenticated store; create a new instance when switching stores. */
export function createMerchantClient(options: MerchantClientOptions) {
  const client = createMerchantTransport(options);
  const { orders } = createMerchantOrders(client);
  return {
    ...createMerchantCatalog(client),
    ...createMerchantAccess(client),
    ...createMerchantStock(client),
    ...createMerchantReviews(client),
    ...createMerchantCapabilities(client),
    ...createMerchantDelivery(client),
    ...createMerchantCouriers(client),
    ...createMerchantAnalytics(orders),
    ...createMerchantSettings(client),
    ...createMerchantPlanUsage(client),
    orders,
    promotions: createMerchantPromotions(client),
    media: createMerchantMedia(client, options.fetch),
  };
}
export type MerchantClient = ReturnType<typeof createMerchantClient>;
