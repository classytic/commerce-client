export interface DeliveryRules {
  mode: "flat" | "zones";
  /** Each zone names region codes; a destination takes the zone naming its nearest region. */
  zones: Array<{ name: string; chargeMinor: number; regions: string[] }>;
  freeOverMinor: number | null;
}
export interface DeliverySettings {
  deliveryChargeMinor: number;
  deliveryRules: DeliveryRules;
  version: number | null;
}
export interface DeliverySettingsUpdate {
  deliveryChargeMinor: number;
  deliveryRules: DeliveryRules;
  expectedVersion: number | null;
}
/** A place the store delivers to: an open code, its label, the region it sits in (`null` = top level). */
export interface DeliveryRegion {
  code: string;
  label: string;
  parent: string | null;
}
export interface DeliveryQuoteInput {
  promoCode?: string;
  lines: Array<{
    productId: string;
    variantSku?: string;
    customSizing?: import("../storefront/types.js").CustomSizingInput;
    quantity: number;
  }>;
  /** The destination's region code from `deliveryRegions(parent?)` (BD: `bdAreaRegion` from `./bd` for a bd-areas area id). */
  region?: string;
  country?: string;
}
export interface DeliveryQuote {
  discountMinor?: number;
  taxMinor?: number;
  grandTotalMinor?: number;
  quoteToken?: string;
  promotion?: {
    appliedCodes: string[];
    rejectedCodes: Array<{ code: string; reason: string }>;
  };
  subtotalMinor: number;
  deliveryChargeMinor: number;
  currency: string;
  zone?: string;
  freeDelivery?: boolean;
}
