import { createCrudApi } from "@classytic/arc-next/api";
import type { ArcClient } from "@classytic/arc-next/client";
import type {
  MerchantPromotion,
  PromotionInput,
  PromotionConfiguration,
  PromotionAction,
} from "./types.js";

export function createMerchantPromotions(client: ArcClient) {
  const api = createCrudApi<MerchantPromotion, PromotionInput, PromotionInput>(
    "discount-codes",
    {
      client,
      basePath: "",
      cache: "no-store",
    },
  );
  const id = (value: string) => {
    if (!/^[a-f\d]{24}$/i.test(value))
      throw new Error("A promotion ID is required.");
    return value;
  };
  return Object.assign(api, {
    configuration: (value: string, options: { signal?: AbortSignal } = {}) =>
      api.invokeRoute<PromotionConfiguration>({
        path: `/${id(value)}/configuration`,
        options,
      }),
    transition: (value: string, action: PromotionAction) =>
      api.invokeRoute<MerchantPromotion>({
        method: "POST",
        path: `/${id(value)}/action`,
        data: { action },
      }),
  });
}
