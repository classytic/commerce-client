export interface PromotionInput {
  name: string;
  code: string;
  discountMode: "percentage" | "fixed";
  /** Percentage, or integer minor units for a fixed discount. */
  discountAmount: number;
  maxDiscountAmount?: number | null;
  minimumAmount: number;
  usageLimit: number;
  startsAt?: string | null;
  endsAt?: string | null;
  applicableProductIds: string[];
  applicableCategories: string[];
}
export interface MerchantPromotion {
  _id: string;
  __v: number;
  name: string;
  status: "draft" | "active" | "paused" | "expired" | "archived";
  usedCount: number;
  maxUsageTotal: number;
  startsAt?: string;
  endsAt?: string;
}
export interface PromotionConfiguration {
  program: MerchantPromotion;
  rule: {
    minimumAmount: number;
    applicableProductIds: string[];
    applicableCategories: string[];
  };
  reward: {
    discountMode: "percentage" | "fixed";
    discountAmount: number;
    maxDiscountAmount?: number;
  };
  voucher: { code: string; usageLimit: number; usedCount: number };
}
export type PromotionAction = "activate" | "pause" | "archive";
