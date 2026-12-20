/** Store-scoped OAuth for a merchant site. Register the exact callback in the Store dashboard. */
import {
  createOAuthClient,
  OAuthLoginError,
  type OAuthClientOptions,
  type OAuthLoginErrorCode,
  type OAuthProfile,
  type OAuthTokens,
} from "@classytic/arc-next/auth-oauth";
import type { TokenStorage } from "@classytic/arc-next/auth-token";
import {
  createStorefrontClient,
  type StorefrontClientOptions,
} from "../storefront/client.js";
import type { DeliveryQuoteInput } from "../delivery/types.js";
import type {
  GuestCheckoutInput,
  GuestCheckoutOptions,
  StorefrontRequestOptions,
} from "../storefront/types.js";

export {
  OAuthLoginError as ShopperLoginError,
  PENDING_LOGIN_TTL_MS,
} from "@classytic/arc-next/auth-oauth";
export type ShopperLoginErrorCode = OAuthLoginErrorCode;
export type ShopperProfile = OAuthProfile;
export type ShopperTokens = OAuthTokens;

export interface ShopperLoginStorage {
  get(
    key: string,
  ): string | null | undefined | Promise<string | null | undefined>;
  set(key: string, value: string): void | Promise<void>;
  remove(key: string): void | Promise<void>;
}

export interface ShopperLoginOptions extends Omit<
  OAuthClientOptions,
  "storage" | "scopes"
> {
  storage: ShopperLoginStorage | TokenStorage;
  scopes?: readonly string[];
}

export const DEFAULT_SHOPPER_SCOPES = [
  "openid",
  "profile",
  "email",
  "offline_access",
  "orders",
] as const;

export function createShopperLogin(options: ShopperLoginOptions) {
  const { storage, scopes = DEFAULT_SHOPPER_SCOPES } = options;
  const { getUserInfo, ...oauth } = createOAuthClient({
    ...options,
    scopes,
    storage:
      "getItem" in storage
        ? storage
        : {
            getItem: async (key) => (await storage.get(key)) ?? null,
            setItem: (key, value) => storage.set(key, value),
            removeItem: (key) => storage.remove(key),
          },
  });
  return { ...oauth, getCustomer: getUserInfo };
}

export type ShopperLogin = ReturnType<typeof createShopperLogin>;

/** Require an active shopper for private operations. Use createStorefrontClient for explicit guest checkout. */
export function createShopperClient({
  auth: settings,
  ...options
}: StorefrontClientOptions & { auth: ShopperLoginOptions }) {
  const shop = createStorefrontClient(options);
  const auth = createShopperLogin(settings);
  async function token() {
    const value = await auth.accessToken();
    if (!value)
      throw new OAuthLoginError(
        "session_ended",
        "Sign in with this store first.",
      );
    return value;
  }
  return {
    ...shop,
    auth,
    async myOrders(request: StorefrontRequestOptions & { page?: number } = {}) {
      return shop.myOrders({ ...request, shopperToken: await token() });
    },
    async quoteDelivery(
      input: DeliveryQuoteInput,
      request: StorefrontRequestOptions = {},
    ) {
      return shop.quoteDelivery(input, {
        ...request,
        shopperToken: await token(),
      });
    },
    async checkout(
      input: GuestCheckoutInput,
      request: Omit<GuestCheckoutOptions, "shopperToken">,
    ) {
      return shop.checkout(input, { ...request, shopperToken: await token() });
    },
  };
}

export type ShopperClient = ReturnType<typeof createShopperClient>;
