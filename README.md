# @classytic/commerce-client

`@classytic/commerce-client` calls the shared Spine storefront resources.
It exposes profile, catalog, guest checkout and order tracking. The backend must
compose those resources, as Classytic Commerce does; the ERP's older checkout endpoints have
a different contract.

Install with `npm install @classytic/commerce-client`.
Use the peer versions in the package manifest and Node `^22.22.2 || ^24.15.0 || >=26`.
The signed-in client requires Arc Next's `./auth-oauth` entry (planned minimum `0.28.0`).
The storefront client imports no React hooks, Next.js APIs, merchant credentials or server kernels.

```ts
import { createStorefrontClient } from "@classytic/commerce-client";
import type { GuestCheckoutInput } from "@classytic/commerce-client/types";

const shop = createStorefrontClient({
  apiUrl: "http://localhost:4140/api/v1", // Full API mount, including its prefix.
  store: "store-alpha",
});
const profile = await shop.profile();
const page = await shop.products({ limit: 20, category: "mugs" });
const next = page.next
  ? await shop.products({ after: page.next, limit: 20, category: "mugs" })
  : null;
const kidsPicks = await shop.products({
  category: ["kids-dresses", "soft-toys"],
}); // only these
const categories = await shop.categories(); // only headings this shop sells from
// category=clothing includes products assigned to its descendants.
const product = await shop.product("blue-mug");
```

Each instance captures its API mount and store. Dashboard `configureClient` and
`configureAuth` settings cannot change its routing or add credentials. Cookies
are omitted. Construct separate instances for separate stores or SSR requests.

## Checkout from a frontend cart

```ts
const input: GuestCheckoutInput = {
  lines: [{ productId: product.id, quantity: 2 }],
  customer: { name: "Buyer", phone: "01712345678" },
  shippingAddress: { line1: "Road 4", city: "Dhaka", country: "BD" },
};
// Create once for this attempt, outside any retry handler.
const idempotencyKey = crypto.randomUUID();
const placed = await shop.checkout(input, { idempotencyKey });
const status = await shop.orderStatus(placed);
```

`shop.reviews()` returns the store's rating and what customers wrote. Once an order is delivered, `shop.submitReview({ purchase: { type: 'order', ref: placed.orderNumber }, rating: 5, name }, { accessToken: placed.accessToken, idempotencyKey })` leaves one review for it. `shop.purchaseReview(purchase, { accessToken })` says whether it can be reviewed yet and what was already written. A seller answers with `merchant.reviews.respond(id, text)`.

Keep the input and key unchanged when retrying a lost response. Use a new key
when the buyer intentionally starts another order. The SDK does not generate a
fallback key. The server resolves prices, publication, variants, delivery charges
and totals. Multiple active variants require `variantSku` on each relevant line.
Do not send prices or lifecycle/payment state.

Money stays in integer minor units. Display it using the primitives money helpers;
do not assume every currency has two decimal places. This client does no pricing
arithmetic and stores no cart.

The checkout result includes an access token bound to that store and order. Keep
it privately for the buyer; the SDK puts it in `x-order-access`, never the URL.
It does not persist tokens or place them in logs. Status reads use `no-store` and
omit buyer contact/address. Shipment and delivery are fulfillment facts; delivery
alone does not establish COD collection.

## Requests and errors

Read methods accept an optional `{ signal }`; checkout takes it alongside its
required `idempotencyKey`. The client timeout defaults to 15 seconds and can be
configured with `timeoutMs`. A custom `fetch` transport is available for embedding
and tests; ordinary browser/Node consumers use the runtime's fetch.

```ts
import { isArcApiError } from "@classytic/arc-next/client";

try {
  await shop.checkout(input, { idempotencyKey });
} catch (error) {
  if (isArcApiError(error)) {
    // Inspect status/code/fieldErrors; preserve the attempt key for a retry.
    console.error(error.code, error.fieldErrors);
  }
}
```

Arc Next owns HTTP parsing, timeouts and the canonical error contract. Category
reads return the data array; product pages retain their cursor metadata.
The server remains the authority for validation;
unknown filters and extra checkout fields fail there.

Products use bounded cursor pages. Categories currently return at most 100 active
entries. Merchant catalog/order CRUD, integrations, key management and React hooks
are outside this public client.

`products({ q, category, limit, after })` searches product names literally,
case-insensitively, inside the selected store’s published catalog. Search terms
are limited to 100 characters. Pagination preserves the same search/category
filters; `next: null` marks the final page.

## Signed-in storefronts

Register an HTTPS return address without a query or fragment in **Store settings → Storefront sign-in**. Copy the public client ID. The merchant site needs no client secret, administrator session or API key. Use the Store API's auth mount for orders. A central identity provider has separate scopes.

```ts
import { createShopperClient } from "@classytic/commerce-client/shopper-login";

const shop = createShopperClient({
  apiUrl: "https://api.example/api/v1",
  store: "my-store",
  auth: {
    authUrl: "https://api.example/api/auth",
    clientId: publicClientId,
    redirectUri: "https://shop.example/account/callback",
    storage: sessionStorage,
  },
});

async function signIn() {
  const { url } = await shop.auth.startLogin({ returnTo: "/account/orders" });
  location.assign(url);
}

async function finishSignIn() {
  const url = location.href;
  history.replaceState(null, "", location.pathname);
  const { returnTo } = await shop.auth.handleCallback(url);
  location.replace(returnTo ?? "/");
}

async function orderHistory() {
  const { data, hasNext } = await shop.myOrders({ page: 1 });
  return { data, hasNext };
}
```

Create one instance per tab. Run `finishSignIn` once on the callback page. Load `shop.auth.getCustomer()` only when needed. Public product reads stay anonymous. Order history uses the store bearer. Delivery quotes and checkout send the shopper token in `X-Shopper-Token`. If login expires, these operations require sign-in. Keep guest checkout explicit with `createStorefrontClient`. A retry keeps the same buyer, input and idempotency key.

Use `shop.auth.logout()` to clear local state. Clear private views and caches too. If `revoked` is false, remote revocation is unconfirmed. Keep private data out of shared caches. Sites using their own UI can compose `createShopperLogin` and call `storefront.myOrders({ shopperToken, page })` directly.

## Merchant dashboard and backend clients

Use the separate [`/management` entry](management.md) for authenticated products,
categories, media, order commands, store settings, Telegram connections,
notification delivery history and API keys. The root entry remains isolated for
public storefronts.

Delivery quotes accept `country` alongside `lines` and `region` (the code of a region from
`deliveryRegions(parent?)`); the checkout's `shippingAddress.region` must be the quoted one. Send
the destination country when known so the preview applies the same country restriction as
checkout. A country's region codes: its subpath (`@classytic/commerce-client/bd`).

`/category-tree` exports framework-independent `categoryNavigation` and
`categoryChoices` helpers. Public categories include `parent`, `parentPath`,
`description`, `image`, optional `bannerImage` and `displayOrder`; navigation omits children whose parents
are absent from the public category list.
`image` is for cards/navigation; `bannerImage: { url, alt? }` is for a category page.

Brihot owns the category list. `/product-categories` exports it as `productCategories` (slug, English and Bangla
names, kinds) with the `ProductCategorySlug` type, for code that names a category:
`const menu = ['kids-dresses', 'soft-toys'] satisfies ProductCategorySlug[]` fails to compile on a typo. Product tags
are the seller's own words and have no list.

## Storefront product filters

```ts
const featured = await shop.products({ collection: "featured", limit: 8 });
const summerSale = await shop.products({
  tag: "summer",
  onSale: true,
  limit: 8,
});
const affordable = await shop.products({
  category: "clothing",
  minPrice: 0,
  maxPrice: 100000,
  sort: "price-asc",
});
```

Filters combine with AND. A tag or collection matches its exact stored name.
`category` includes descendants; `q` searches product names literally. Price bounds
are inclusive integer minor units on the product's base price; variant adjustments
are not part of that range. Sort values are `newest` (default), `price-asc` and
`price-desc`. Price sorting includes products with a numeric base price.

`next` is an opaque Mongokit cursor: pass it back as `after` with the same filters
and sort. Restart pagination when filters change. Public calls always enforce the
resolved store and published/priced visibility, and reject unknown query fields.
Merchant `products.getAll({ params })` continues to use Arc's normal allowed query
syntax, including tags, collections and base-price bracket filters.

### Managed collections

A collection is a store-owned merchandising group, independent of the category
hierarchy. Enable `modules: { collections: true }` on the catalog engine and mount
`createStorefrontCollectionResource` from `@spinekit/catalog/collections-storefront`.
Disabled engines register no collection model or indexes. The SDK stays browser-safe
and does not import catalog, MongoDB, React or the server modules.

```ts
const groups = await storefront.collections({ featured: true, limit: 8 });
const collection = await storefront.collection("eid-picks");
const products = await storefront.products({
  collection: collection.slug,
  category: "children", // optional; intersects the collection
  tag: "cotton", // optional
  sort: "newest",
  limit: 20,
});
// Pass groups.next / products.next as `after`, retaining the same filters.
```

Only visible collections are public. Hidden or missing collection filters return 404. `featured` and `displayOrder` are editorial settings, not sales rankings.
A collection does not belong to a category: its products can span categories, or a
frontend can intersect both filters. Storefront sections and page layout stay in
the frontend.

Merchant collection edits use the version returned by the management API:

```ts
await merchant.collections.update({
  id: collection._id,
  data: { name: "Summer favourites" },
  version: collection.__v,
});
```

Arc Next sends `If-Match` for this version. A 412 response means another editor
changed the collection: reload and review the latest record before saving again.
Keep the original version with an open draft; do not silently retry with a newer
version.

Quantity inventory is documented in [management.md](management.md#stock).

## Optional structured content

Use the separate [`/content` entry](content.md) for published storefront sections
and scoped merchant editing. Drafts, publishing and trusted templates require the
optional CMS module in the API.

For an AI coding agent, use the packaged
[CMS integration skill](skills/commerce-content/SKILL.md). It covers page loading,
IDs, tenant scoping and request reuse. Copy its folder into your agent's skills
directory, or give the agent that file together with `content.md`.

Optional booking management and storefront examples: [booking guide](booking.md).

## Public query options and source layout

`createStorefrontQueries({ apiUrl, store })` from
`@classytic/commerce-client/storefront/query-options` supplies public `products()`
and `product(slug)` query options. These read anonymously and partition cache keys
by store. Private guest-order access stays outside this shared public cache.
Catalog reads do not force a fetch cache mode; configure server caching under the
host framework's rules. Checkout, quotes, order status and booking availability
remain uncached.

Source files live by feature: `src/storefront`, `src/merchant`, `src/transport`,
`src/bookings`, `src/content`, `src/delivery`, `src/catalog`, `src/media`,
`src/platform` and `src/query`. `tsdown.config.ts` maps public entries directly to
those modules; do not add forwarding files at the source root. Merchant client
composition delegates to feature factories. `npm run format:check`,
`npm run typecheck`, `npm test` and `npm run build` validate changes. For local
consumer development, build first and run `npm run dev:sync` from the app; the sync
script checks dependency identities and copied artifact hashes.

## Promotions

See [promotions.md](./promotions.md) for merchant configuration, server quotes,
redemption limits and safe checkout retries.

Store-owned email setup and owner alerts: [notification guide](notifications.md).
