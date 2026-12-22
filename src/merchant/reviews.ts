import { createCrudApi } from "@classytic/arc-next/api";
import type { ArcClient } from "@classytic/arc-next/client";
import type { MerchantReview } from "./types.js";

/** What customers wrote about the store. The seller reads and answers; nothing here edits, hides or deletes a review. */
export function createMerchantReviews(client: ArcClient) {
  const api = createCrudApi<MerchantReview>("reviews", {
    client,
    basePath: "",
    cache: "no-store",
  });
  return {
    reviews: {
      /** `unanswered`: only those the store has not replied to. */
      list: (
        query: { page?: number; limit?: number; unanswered?: boolean } = {},
        options: { signal?: AbortSignal } = {},
      ) => {
        const { unanswered, ...page } = query;
        return api.getAll({
          params: {
            sort: "-createdAt",
            ...page,
            ...(unanswered
              ? { "response[exists]": "false", "status[ne]": "hidden" }
              : {}),
          },
          options,
        });
      },
      /** The store's public answer; a second one replaces the first. */
      respond(id: string, body: string) {
        if (!/^[a-f\d]{24}$/i.test(id))
          throw new Error("A review ID is required.");
        return api.dispatchAction<MerchantReview>({
          id,
          action: "respond",
          data: { body },
        });
      },
    },
  };
}
