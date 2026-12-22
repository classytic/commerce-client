import { createCrudApi } from "@classytic/arc-next/api";
import type { ArcClient } from "@classytic/arc-next/client";
import type {
  MerchantProduct,
  ProductInput,
  MerchantCategory,
  MerchantCategoryTree,
  MerchantCollection,
  CollectionInput,
  CollectionUpdate,
} from "./types.js";

export function createMerchantCatalog(client: ArcClient) {
  const config = { client, basePath: "", cache: "no-store" as const };
  const categories = createCrudApi<MerchantCategory>("categories", config);
  const products = createCrudApi<
    MerchantProduct,
    ProductInput,
    Partial<ProductInput>
  >("products", config);
  return {
    products: Object.assign(products, {
      deleteVariant: ({ id, sku }: { id: string; sku: string }) => {
        if (!/^[a-f\d]{24}$/i.test(id))
          throw new Error("A product ID is required.");
        if (!sku.trim() || sku.length > 100)
          throw new Error("A variant SKU is required.");
        return products.invokeRoute<{
          removedSkus: string[];
          removedSkuRefs: string[];
          remaining: number;
        }>({
          method: "POST",
          path: `/${id}/action`,
          data: { action: "delete-variant", sku },
        });
      },
    }),
    /** Brihot owns the list; a store picks from it, so there is nothing to create, change or delete. */
    categories: {
      getAll: categories.getAll.bind(categories),
      tree: (options: { signal?: AbortSignal } = {}) =>
        categories.invokeRoute<MerchantCategoryTree[]>({
          path: "/tree",
          options,
        }),
    },
    collections: createCrudApi<
      MerchantCollection,
      CollectionInput,
      CollectionUpdate
    >("collections", config),
  };
}
