# Store-owned email alerts

Use a captured merchant client with bearer credentials and an organization ID.
Public storefront code must not receive these credentials.

1. Read `merchant.integrations.catalog()` and render the email provider's fields.
2. Call `merchant.integrations.connect` with `service: 'email'`, `provider: 'email'`,
   `credentials: { provider: 'resend', fromEmail: 'sender@example.com', apiKey }`,
   `label: 'Email'` and `enable: true`. Require `status === 'connected'`.
3. Read `merchant.notifications.settings()`. Save the owner address with:

```ts
await merchant.notifications.updateSettings({
  newOrderEmailEnabled: true,
  recipientEmail: "owner@example.com",
  expectedVersion: settings.version,
});
```

The sender connection and receiving address are separate. Supported SMTP presets
include Resend, SendGrid, SES, Mailgun, Gmail (app password) and custom SMTP. Keep
sending secrets out of query/mutation caches and logs; blank secrets preserve
stored values. Do not supply tenant scope in a request body.

Defaults disable email alerts. Save conflicts require reloading settings; preserve
the user's draft. New-order alerts use the owner's configured address, independently
of the customer's email. Customer order emails are not enabled. Unconnected or
paused channels create no new delivery-history rows, and do not backfill later.
Account/password-reset mail remains the platform's responsibility.
