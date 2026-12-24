# Changelog

## 0.11.0 — 2026-12-25

- ⚠ Peer raised: `@classytic/repo-core` >=0.42.0. Consumers: meet the raised floor.
- A service says how its price is told: `BookingService.priceDisplay` and `ServiceInput.typeData.priceDisplay` are `from`, `on_request` or absent (exact). A price on request arrives as zero: read `priceDisplay` before showing an amount. Needs `@classytic/validation` 0.8.0.
- A guest may leave the choice of person to the shop: `BookingInput.resourceRef` is optional, and the answer's `anyResource` and `resourceName` say so and who it is. Needs `@spinekit/reservation` with it. Additive.
- Merchant `bookings.calendar({ from, to })` (bookings per day and how many wait for a price) and `bookings.setPrice(id, body, key)`; `bookings.action` takes a check-out body naming who did the work. Additive.
- `BookableResourceInput.memberRef` links a column to a store member; an empty string unlinks. `MerchantCategoryTree.statesPrices` marks a group whose services must show a price. Additive.
- Several lengths in a row (a pitch for 1 to 3 hours): `BookingService.maxConsecutive`, `consecutive` on the slot query and `BookingInput`, `ServiceInput.typeData.maxConsecutive`. A slot's `price` is for all of them. Additive.
- Storefront `bookings.moveSlots(access, { from, to })`: where the guest's own booking can move, its present time counted as free. Use it instead of `slots()` for a move. Needs `@spinekit/reservation` with it. Additive.
- Merchant `bookings.report({ from, to })`: how full each person or place was, at which hours, and how bookings ended. Needs `@spinekit/reservation` with it. Additive.
- `StorefrontShopInfo.selling` (`StorefrontClosed`): why a store takes no new online orders or bookings now, only showing its items or paused until a day; absent = it takes them. Needs `@spinekit/platform` with it. Additive.

- `StorefrontOrder` carries `lines`, `confirmedAt`, `canceledAt` and, on a status read, `parcels` (sent, delivered, tracking): enough for a receipt. Types `StorefrontOrderLine`, `StorefrontParcel`. Needs `@spinekit/order` with it. Additive.

## 0.10.0 — 2026-12-22

- `apiKeys.rotate(id, expiresInDays?)` sets how long the new secret lasts. Additive.
- Merchant `couriers.config` and `couriers.customerHistory(orderNumber)`: what the store's own couriers know of deliveries to an order's phone number (types `CourierConfig`, `CustomerHistory`). Needs a server with `GET /logistics/customer-history/:orderNumber`. Additive.
- Storefront `tracking` and `reportConversion`: a store's own Meta pixel, TikTok pixel and Google Analytics property, and one order or booking reported to them. Needs a server that mounts `@spinekit/analytics/storefront`. Additive.

## 0.9.0 — 2026-12-22

- Storefront `reviews`, `rating` and `submitReview`: read a store's reviews, and leave one for a completed order or booking with its access token. Needs a server that mounts `@spinekit/review/storefront`. Additive.
- `purchaseReview` tells a status page whether its order or booking can be reviewed and what was written. Merchant `reviews.list` (`unanswered` for those without a reply) and `reviews.respond`; type `MerchantReview`. Additive.
- ⚠ Categories are Brihot's own list. `merchant.categories` is `getAll` and `tree` only; `create`, `update`, `delete`, `getById`, `CategoryInput` and `CategoryUpdate` are removed. `createMerchantQueries().categories` is `{ tree() }`. Needs the Store server on the fixed list. Consumers: stop creating categories; send a slug of the list as `categorySlug`.
- `products({ category })` takes several categories; an empty list throws. Needs `@spinekit/catalog` with several categories.
- `StorefrontCollection` carries `productCount`. Additive.
- Add `./product-categories`: `productCategories` (slug, English and Bangla names, kinds) and the `ProductCategorySlug` type, generated from the Store server's list.
- `StorefrontCategory` and `MerchantCategory` carry `labels`; the storefront one `productCount` and `counts`, the merchant one `sells`: sent when the platform owns the category list (`@spinekit/catalog/taxonomy`). `BookingService` carries `categorySlug`, `images` and `compareAtPrice`. Additive.

## 0.8.0 — 2026-12-20

- Add `createShopperClient` at `./shopper-login` and typed `myOrders`. The auth storage namespace now includes issuer, callback and scopes. Shoppers must sign in again.

- Storefront `bookings.servicesPage()` includes the branch’s optional `horizonDays` so guest pickers can clip the last request. Existing clients can ignore it. Covered by `tests/bookings-client.test.ts`.

## 0.6.1 — 2026-12-13

- 0.6.1: ranges from the fleet catalog, always >=floor (peers react >=19.3.1, @classytic/repo-core >=0.41.0; dependencies @classytic/arc-next >=0.25.0). Built with tsdown 0.23 and TypeScript 7 (declarations keep their docblocks), tested on vitest 5; installs with pnpm; release notes come from changesets. Peer `@classytic/repo-core` declared (its types appear in the published declarations). Consumers: meet the raised peer floors.

## 0.6.0 — 2026-12-10

- Peers and dev pins raised to the latest published.

- `createStorefrontClient(...).shopInfo()` reads `GET /storefront/:store/shop-info` (`StorefrontShopInfo`: receipt and contact details from `storefront.profile`). Needs the store server mounting `@spinekit/platform/storefront-profile-resource`.

- ⚠ `promotions` targets `/discount-codes` (the `@spinekit/promo/discount-codes` default prefix), not `/promotions`; new `planUsage.current(signal?)` reads `GET /plan-usage` (`PlanUsage[]`, one row per plan meter, `@spinekit/core/access/quota-usage`). Needs the store server on those prefixes. Consumers: read the `orders` meter from `planUsage.current()` instead of `orders` `GET /plan/usage`.

- `BookingSlots` slots carry `price` (minor units): a time-priced service varies by slot. Send the chosen slot's `price.amount` as `expectedPriceMinor`, not the service price. Needs `@spinekit/reservation` with slot prices on `/slots`.

- ⚠ Delivery is a region tree, not Bangladesh districts: `DeliveryRegion { code, label, parent }`; `DeliveryRules.zones[].regions` (codes) replaces `districts`; storefront `deliveryRegions(parent?)` (`GET /delivery/regions`, `{ requiresRegion, data }`) replaces `deliveryDistricts` / `deliveryAreas`; management `delivery.regions(parent?, signal?)` replaces `delivery.districts`; `DeliveryDistrict` / `DeliveryArea` removed. New `./bd`: `BD_DELIVERY_COUNTRY`, `bdAreaRegion`, `bdAreaIdOf`. Needs `@spinekit/platform` with `./storefront-delivery-resource`. Consumers: read regions by code and label.
- ⚠ The order wire's destination is a region code: `DeliveryQuoteInput.region` and `GuestCheckoutInput.shippingAddress.region` (string) replace `areaId`. Needs `@spinekit/order` with `region` and the store's `deliveryRegions`. Consumers: send `region: region.code` (BD, from a bd-areas area id: `bdAreaRegion(id)`).
- `./management` exports `uploadToStorage(target, body, { fetch?, filename?, signal? })` and `StorageUploadTarget`: a presigned target is PUT with its headers; a `method: 'POST'` target (Cloudinary) is a multipart form with every signed `fields` entry before the file under `fileField` (default `file`); any other method throws before sending. `media.upload` / `media.uploadImage` use it, so Cloudinary deployments upload. Consumers: none to change.

- `./shopper-login` `createShopperLogin({ authUrl, clientId, redirectUri, storage, scopes?, fetch?, crypto?, now? })`: shopper sign-in by OAuth 2.1 code + PKCE (S256, state, Web Crypto, no secret): `startLogin({ returnTo? })` returns the authorize URL, `handleCallback(url)` exchanges the code once, `accessToken()` refreshes before expiry (one refresh shared by concurrent callers), `refresh()`, `getCustomer()` (pairwise `sub`), `logout()` revokes the refresh token; tokens live only in the caller's `storage`; failures are `ShopperLoginError` with a closed `code`. `checkout(..., { shopperToken })` and `quoteDelivery(..., { shopperToken })` send `X-Shopper-Token`. Consumers: none to change.

- ⚠ `analytics.overview` reads the server's sales figures (`kpiSummary` and `revenueByStatus` over `placedAt`, `@spinekit/order` >=0.20) and re-derives nothing: `summary` is `{ orderCount, salesGross, salesTax, salesNet, refundedNet, netAfterRefunds, averageOrderNet, uniqueCustomers, pendingOrders, pendingNet, fulfilledOrders, fulfilledNet, canceledOrders, canceledGross }` with `salesNet` EXCLUDING VAT; `statuses[]` is `{ status, orderCount, salesGross, salesNet }`. Consumers: read the new fields; `totalOrderValue` and `averageOrderValue` are gone.

- Align dependencies with current Arc Next and domain packages; use `products.deleteVariant({ id, sku })` for stock-guarded removal, since product updates retire omitted variants.

- Add merchant notification settings reads and versioned updates, separate from email sender connections.
