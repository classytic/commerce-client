import type { StorefrontProductQuery } from "./types.js";

/** The product list's query string: several categories travel as one comma-separated value. */
export function productParams({ category, ...query }: StorefrontProductQuery) {
  if (category === undefined) return { ...query };
  if (typeof category === "string") return { ...query, category };
  if (category.length === 0)
    throw new Error(
      "Name at least one category, or leave category out for every product.",
    );
  return { ...query, category: category.join(",") };
}
