# Merchant client

## Query factories (optional)

```ts
import { createMerchantClient } from '@classytic/commerce-client/management';
import { createMerchantQueries } from '@classytic/commerce-client/query-options';

const merchant = createMerchantClient({ apiUrl, token, organizationId });
const queries = createMerchantQueries(merchant, session.id); // never use the token as a cache key
const options = queries.products.list({ page: 1, limit: 20 });
// useQuery(options), useSuspenseQuery(options), or queryClient.query(options)
// useMutation(queries.collections.update()) uses Arc Next's write invalidation.
```

Factories expose products, categories, collections and orders; `createContentQueries`
does the same for a merchant content client. Arc Next owns query keys, tenant
partitions, abort forwarding and CRUD mutation invalidation. Create the client per
authenticated store and use a non-secret session ID as its cache scope. Clear
private caches on sign-out; never share a server QueryClient across requests.
Money and stock commands require explicit idempotency keys.
Use `merchant.products.deleteVariant({ id, sku })` to remove a variant;
product updates retire omitted variants. Deletion refuses available or allocated
stock and needs no idempotency key. Refresh the product list after success.
The ordinary SDK entry points do not import TanStack Query or React at runtime.

Import `createMerchantClient` from `@classytic/commerce-client/management`.
Its contracts live in `/management/types`. The guest-only root entry imports
none of this authenticated surface.

Notification delivery records expose `channels` alongside their status. A provider
accepting a message is recorded as sent; it is not evidence that the receiver read
it. Email senders are store-owned integrations:
read `integrations.catalog()` for the enabled email providers and their credential
schemas, then connect the selected sender. Configure the receiving address and
order-alert preference separately through `notifications.settings()` and
`.updateSettings({ newOrderEmailEnabled, recipientEmail, expectedVersion })`.
Do not assume the platform pays for or supplies a sending provider. The receiving
address does not grant permission to send customer emails.

```ts
import { createMerchantClient } from '@classytic/commerce-client/management';

const merchant = createMerchantClient({
  apiUrl: 'https://api.example.com/api/v1',
  token: merchantSessionToken,
  organizationId: selectedStoreId,
});
const products = await merchant.products.getAll({ params: { page: 1, limit: 20 } });
const categories = await merchant.categories.tree();
const orders = await merchant.orders.list();
```

Each instance captures one bearer credential and store. Create another instance
on session or store changes. Cookies and automatic command keys are disabled.
The server authorizes every operation; choosing a store ID grants no access.

Product/category APIs use Arc Next's typed CRUD methods. Order writes expose
only supported commands (`confirm`, `start_processing`, `ship`, `deliver`,
`cancel`) and cash collection. Generate a key once per command attempt and keep
it, its amount and its body unchanged across retries.

```ts
const key = crypto.randomUUID();
await merchant.orders.command(orderNumber, { action: 'confirm' }, key);

// After complete delivery and actual receipt of cash, with the collect permission:
const collectionKey = crypto.randomUUID();
await merchant.orders.collect(orderNumber, amountMinor, collectionKey);
```

`media.upload(file)` uses the shared start-write → storage PUT → complete-write
protocol. Merchant authorization goes to the API; the storage PUT receives only
its presigned headers and file bytes. A failed PUT does not confirm an upload.
Settings updates carry `expectedVersion`; refetch after a conflict before saving.

`integrations.catalog()` describes enabled providers and credential fields.
`integrations.connect()` stores/tests a connection for the authenticated store;
`command(id, 'test' | 'enable' | 'disable')` controls it and `remove(id)` disconnects
it. `notifications.list()` reads paginated delivery evidence. These routes may be
absent when the deployment has no notification credential encryption key.

`apiKeys.options()` returns live scope grants, ownership permissions and lifetime
bounds. Use them to construct `apiKeys.create(input)`. `apiKeys.list('me' | 'branch')`
returns safe records; `rotate(id)` returns a replacement secret and `revoke(id)`
disables one. Creation/rotation require a fresh bearer session. Store the returned
secret on your server: it is shown once, cannot be read later and should never be
placed in query caches or browser storage. These mutations have no automatic
retry; refresh the key list after an uncertain outcome before retrying.

`analytics.overview({ from, to }, { signal })` reads the store's sales from two
server aggregations (`kpiSummary`, `revenueByStatus`) over `placedAt`. Supply ISO
timestamps for an inclusive start and exclusive end, at most 92 days apart. Read
the configured currency through `settings.get()`. Amounts are integer minor units.

`salesNet` is the sales EXCLUDING VAT, `salesGross` what the goods were charged
(VAT included) and `salesTax` the VAT; delivery is outside all three. A sale is
every order but a draft or a canceled one (pending and refunded orders are sales);
refunds are `refundedNet`, and `netAfterRefunds = salesNet - refundedNet`. The
pending, fulfilled (`fulfilled` and `completed`) and canceled splits are the
server's, never re-derived here. These metrics do not measure received cash
or prove delivery. Order-read permission is required, including `read:orders`
for API keys; organization IDs in query parameters cannot widen the store scope.

## Category hierarchy

`categories.tree({ signal })` returns nested categories with `children` and
`totalProductCount`. `parent` is the parent category's slug; `null` moves a category
to the top level. Slugs are permanent after creation. Omit a blank create slug to
generate it from the name; update names without resending a slug.

Import `categoryChoices` from `@classytic/commerce-client/category-tree` for
breadcrumb labels. Pass the edited slug as its second argument to exclude that
category and all its descendants from parent choices.

`media.uploadImage(file, 'categories')` optimizes a category image using the
category-folder policy. Send `image: null` to clear its reference; detached-media
cleanup follows the server's normal governance policy.

Product writes also accept `tags`, `collections` and
`defaultMonetization.pricing.compareAtPrice`. The catalog derives `onSale`; clients
never set it. Tags and collections use the existing catalog arrays, with no
additional collection-management service.


### Media library

`client.media.list({ params: { page: 1, limit: 20, folder: 'products' } })`
returns tenant-scoped media and pagination. `client.media.remove({ id })` uses
the media resource's guarded delete; an in-use image is refused by the server.

`client.media.uploadImage(file, folder)` resolves the server's transform policy
through media-transform before requesting storage writes. The server must accept
every output format in its policy, including the browser encoder's fallback.
Passthrough thresholds and dimensions belong to that policy, rather than the UI.

## Managed collections

```ts
const collection = await merchant.collections.create({ data: {
  name: 'Eid picks', // slug is generated when omitted
  description: 'Pieces for the celebrations.',
  isActive: true,
  featured: true,
  displayOrder: 10,
} });
await merchant.products.update({ id: productId, data: {
  collections: [collection.slug], // replaces this product's memberships
} });
await merchant.collections.update({ id: collection._id, data: {
  name: 'Our Eid edit', // preserves its permanent slug
} });
```

Collections use the same store-bound bearer client and Arc Next CRUD/pagination
contract as products. Create a new client when switching stores. Slug uniqueness
is per store. An unknown or foreign collection cannot be assigned. A collection
cannot be deleted until products release its slug; hide it instead when keeping
memberships. Upload cover images with `merchant.media.uploadImage(file,
'collections')` and pass `{ url, alt }` as `image`.

Existing string labels require the Brihot server's `collections:migrate` script
before switching an existing storefront to managed collection navigation. It is a
per-store dry run by default; it creates metadata without rewriting memberships.

## Stock

Brihot uses available quantities per product/variant. New products default to
tracked; existing products keep their saved setting. Untracked products have no
quantity limit. Set counts before enabling tracking on an existing product.

```ts
const stock = await merchant.stock.read(productId);
const item = stock.items[0];
await merchant.stock.setQuantity(productId, {
  variantSku: item.variantSku, // omit for a simple product
  quantity: 12,
  expectedQuantity: item.quantity,
}, crypto.randomUUID()); // create once; reuse on a transport retry
await merchant.products.update({ id: productId, data: {
  inventory: { stockTracked: true },
} });
```

Use `stock.query(productIds)` for a table page (maximum 50 products), rather than
one request per row. A stale count returns 409; reload before submitting a new
count. Checkout deducts atomically and refuses insufficient stock. Canceling an
unshipped order restores its quantity once; shipping does not deduct again.

Storefront products optionally expose `stock: { tracked, quantity, variants }`.
Use a selected variant's quantity, disable sold-out options and cap the quantity
input. These values inform the UI; checkout always validates current stock.


Store capability settings use the captured merchant scope:

```ts
const current = await client.capabilities.read();
await client.capabilities.update({ mode: 'products', expectedVersion: current.version });
```

Modes are `products`, `bookings`, and `both`. Offer only modes allowed by
`current.available`; the server rejects unavailable modes and stale versions.
Brihot currently enables Products only. A mode change affects new operations,
not historical order access, cancellation or completed checkout replay.


Guest salon/appointment example: `verticals/commerce-platform/examples/salon`.
Public methods are `storefront.bookings.services()`, `.slots({ serviceId, from,
to })`, `.create(input, { idempotencyKey })`, `.read({ id, accessToken })`, and
`.cancel({ id, accessToken }, { idempotencyKey })`. Import DTOs from
`@classytic/commerce-client/booking-types`. Preserve both input and key after an
uncertain result; cancellation uses its own key. No dashboard token is needed.
Check store capabilities before presenting booking management or checkout.


### Custom sizing

Set `product.customSizing` to `{ unit: 'in' | 'cm', fields: [{ code, label, required, min, max }] }` and mark the relevant `variants[].customSizing: true`. A custom-size variant uses its normal `priceModifier`; the browser never supplies a surcharge. Set the product configuration to `null` and clear variant flags to disable it.

Storefront quote and checkout lines accept `customSizing: { measurements: { chest: 12.5 }, note?: string }`. The catalog validates the selected variant and the configured fields. Persisted order lines expose `snapshot.metadata.customSizing` with trusted labels, units and values. Include measurements and notes in the cart-line identity so different requests do not merge. Preserve them with the checkout idempotency key when retrying.

### Variant image references

`images[].id` identifies an attachment within the product. Set a variant's optional `imageId` to one of those IDs, or `null` to use the product cover. Assign IDs before a single create request if it also contains variant image selections; otherwise Catalog assigns missing IDs and returns them. Preserve IDs when editing URLs, alt text or image order. Multiple variants can share one attachment.

The write boundary rejects IDs outside the product and duplicate attachment IDs. Removing a product image clears its variant assignments. No file upload is performed by assigning an image; media storage and deletion stay with the existing media library. Existing images without IDs receive them on the next product write.
