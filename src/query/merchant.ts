import { createEntityQueries } from "@classytic/arc-next/query-options";
import { queryOptions } from "@tanstack/react-query";
import type { MerchantClient } from "../merchant/client.js";
import type {
  MerchantProduct,
  ProductInput,
  MerchantCollection,
  CollectionInput,
  CollectionUpdate,
  MerchantOrder,
} from "../merchant/types.js";
import type { createMerchantContentClient } from "../content/client.js";
import type { MerchantPromotion, PromotionInput } from "../promotions/types.js";
import type {
  ContentEntry,
  ContentInput,
  ContentTemplate,
} from "../content/types.js";

function entity(scope: string, resource: string) {
  if (!scope.trim())
    throw new Error("Provide a non-secret session cache scope.");
  return `merchant:${scope}:${resource}`;
}

/** Optional query factories; Arc Next owns identity partitions, abort signals and mutation invalidation. */
export function createMerchantQueries(client: MerchantClient, scope: string) {
  const products = createEntityQueries<
    MerchantProduct,
    ProductInput,
    Partial<ProductInput>
  >(client.products, entity(scope, "products"));
  const category = entity(scope, "categories");
  return {
    promotions: createEntityQueries<
      MerchantPromotion,
      PromotionInput,
      PromotionInput
    >(client.promotions, entity(scope, "promotions")),
    products,
    categories: {
      keys: { all: [category] },
      tree: () =>
        queryOptions({
          // The counts are one store's own: keyed by the same identity as every other read of this client.
          queryKey: [category, "tree", products.partition()],
          queryFn: ({ signal }) => client.categories.tree({ signal }),
          staleTime: 60_000,
        }),
    },
    collections: createEntityQueries<
      MerchantCollection,
      CollectionInput,
      CollectionUpdate
    >(client.collections, entity(scope, "collections")),
    orders: createEntityQueries<MerchantOrder>(
      client.orders,
      entity(scope, "orders"),
    ),
  };
}

export function createContentQueries(
  client: ReturnType<typeof createMerchantContentClient>,
  scope: string,
) {
  const entries = createEntityQueries<
    ContentEntry,
    ContentInput,
    Partial<Pick<ContentInput, "title" | "content">>
  >(client.entries, entity(scope, "content"));
  const templates = createEntityQueries<ContentEntry>(
    client.entries,
    entity(scope, "content-templates"),
  );
  return {
    entries,
    templates: () =>
      templates.route<{ data: ContentTemplate[] }>("/templates", {
        staleTime: 60_000,
      }),
  };
}
