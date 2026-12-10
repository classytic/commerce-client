import { expect, it, vi } from 'vitest';
import { createMerchantClient } from '../src/merchant/client.js';
it('removes a variant through the scoped catalog action and preserves stock refusal', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ code: 'product_delete_blocked', message: 'Stock must be zero', status: 422 }, { status: 422 }));
  const client = createMerchantClient({ apiUrl: 'https://api.test/api/v1', token: 'token', organizationId: 'store-a', fetch });
  await expect(client.products.deleteVariant({ id: '000000000000000000000001', sku: 'SHIRT-M' })).rejects.toMatchObject({ status: 422 });
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe('https://api.test/api/v1/products/000000000000000000000001/action');
  expect(init.method).toBe('POST');
  expect(JSON.parse(String(init.body))).toEqual({ action: 'delete-variant', sku: 'SHIRT-M' });
  expect(new Headers(init.headers).get('x-organization-id')).toBe('store-a');
  expect(new Headers(init.headers).get('authorization')).toBe('Bearer token');
  expect(() => client.products.deleteVariant({ id: '../other', sku: 'SHIRT-M' })).toThrow();
});
