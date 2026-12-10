# Product promotion codes

Merchants manage codes through `createMerchantClient`. Capture one bearer token
and organization per client; recreate it on store switch. The public storefront
never receives merchant credentials.

```ts
const draft = await merchant.promotions.create({
  data: {
    name: 'Welcome offer', code: 'WELCOME10',
    discountMode: 'percentage', discountAmount: 10,
    minimumAmount: 50000, usageLimit: 100,
    applicableProductIds: [], applicableCategories: [],
    startsAt: null, endsAt: null,
  },
  options: { idempotencyKey: savedCreationAttemptKey },
});
await merchant.promotions.transition(draft._id, 'activate');
const config = await merchant.promotions.configuration(draft._id);
```

Amounts are integer currency minor units except percentages. `minimumAmount:
50000` means BDT 500. A fixed discount uses `discountMode: 'fixed'` and its amount
in minor units. Optional `maxDiscountAmount` caps the monetary saving. Product
IDs and category slugs restrict the discounted lines; empty arrays mean all.
Dates are ISO instants. Usage limits are positive integers shared by all buyers.
Codes are unique per organization and permanent after creation.

Pause before editing. Read `/configuration`, then send the complete configuration
through `update({ id, data, version: config.program.__v })`. Close and reload after
a stale-write refusal. Archive to retire a promotion while retaining its orders.
`createMerchantQueries(...).promotions` supplies scoped list/configuration keys.

```ts
const quote = await store.quoteDelivery({
  lines, country: 'BD', region, promoCode: 'WELCOME10',
});
if (!quote.quoteToken || !quote.promotion?.appliedCodes.includes('WELCOME10')) {
  throw new Error('This promotion is not available for the current cart.');
}
// Render quote.promotion.rejectedCodes and quote.discountMinor/grandTotalMinor.
// Keep selection, country, region and code unchanged between this quote and order.
await store.checkout({
  lines, customer, shippingAddress,
  promoCode: 'WELCOME10', quoteToken: quote.quoteToken,
}, { idempotencyKey: savedCheckoutAttemptKey });
```

Quote reads consume no redemption. Placement recalculates from catalog prices
and atomically commits the order, stock and promotion usage; failed placement
consumes nothing. Retry the exact order input with the same key after an uncertain
response. Quotes and placements are uncached. One code applies per checkout;
discounts exclude delivery. A canceled order does not automatically restore a
committed redemption. Guest per-customer limits, gift cards, stacking, booking
discounts and platform-funded offers are outside this Brihot interface.
