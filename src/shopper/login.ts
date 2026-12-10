/**
 * Shopper sign-in for a store's own site: OAuth 2.1 authorization code with PKCE against the
 * platform's hosted login. Framework-free (Web Crypto, `fetch`); a public client, so no secret
 * exists here; tokens live only in the caller's storage adapter. Design: shopper-login.md.
 */

/** Where pending logins and tokens are kept; `localStorage`, `sessionStorage` or a server session all fit. */
export interface ShopperLoginStorage {
  get(key: string): string | null | undefined | Promise<string | null | undefined>;
  set(key: string, value: string): void | Promise<void>;
  remove(key: string): void | Promise<void>;
}

export interface ShopperLoginOptions {
  /** The platform's auth mount, e.g. `https://api.example.com/api/auth`; `/oauth2/*` hangs off it. */
  authUrl: string;
  /** The store's public client id, from its dashboard. */
  clientId: string;
  /** A return address registered on the store's client. */
  redirectUri: string;
  storage: ShopperLoginStorage;
  /** Default {@link DEFAULT_SHOPPER_SCOPES}; `openid` is required. */
  scopes?: readonly string[];
  fetch?: typeof fetch;
  /** Default `globalThis.crypto`. */
  crypto?: Crypto;
  /** Default `Date.now`. */
  now?: () => number;
}

/** The scopes a store site asks for: identity, a refresh token, and its orders. */
export const DEFAULT_SHOPPER_SCOPES = ["openid", "profile", "email", "offline_access", "orders"] as const;

/** A login abandoned for longer than the platform's code lifetime cannot complete. */
export const PENDING_LOGIN_TTL_MS = 10 * 60 * 1000;

/** Refresh this long before the access token's stated expiry. */
const EXPIRY_SKEW_MS = 30 * 1000;

export type ShopperLoginErrorCode =
  | "login_not_started"
  | "login_expired"
  | "state_mismatch"
  | "redirect_mismatch"
  | "authorization_denied"
  | "token_exchange_failed"
  | "session_ended"
  | "invalid_response"
  | "unavailable";

/** Every failure, normalized to a closed code; the platform's own error string rides in `detail`. */
export class ShopperLoginError extends Error {
  readonly code: ShopperLoginErrorCode;
  readonly detail: string | undefined;
  constructor(code: ShopperLoginErrorCode, message: string, detail?: string) {
    super(message);
    this.name = "ShopperLoginError";
    this.code = code;
    this.detail = detail;
  }
}

export interface ShopperTokens {
  accessToken: string;
  /** Epoch milliseconds. */
  expiresAt: number;
  refreshToken: string | null;
  scopes: string[];
}

/** The shopper as this store sees them: `sub` is a per-store pseudonym, never the platform account id. */
export interface ShopperProfile {
  sub: string;
  name?: string;
  email?: string;
  emailVerified?: boolean;
}

interface PendingLogin {
  state: string;
  verifier: string;
  returnTo: string | null;
  createdAt: number;
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function httpUrl(value: string, field: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${field} must be an absolute URL.`);
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (!(url.protocol === "https:" || (url.protocol === "http:" && local)) || url.username || url.password || url.hash) {
    throw new Error(`${field} must be HTTPS (HTTP only on localhost), without credentials or fragment.`);
  }
  return url;
}

function parseJson<T>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function createShopperLogin(options: ShopperLoginOptions) {
  const authUrl = httpUrl(options.authUrl, "authUrl").href.replace(/\/+$/, "");
  const redirect = httpUrl(options.redirectUri, "redirectUri");
  if (redirect.search) throw new Error("redirectUri must not carry a query.");
  if (typeof options.clientId !== "string" || !options.clientId.trim()) throw new Error("clientId is required.");
  const clientId = options.clientId;
  const scopes = [...(options.scopes ?? DEFAULT_SHOPPER_SCOPES)];
  if (!scopes.includes("openid")) throw new Error("scopes must include openid.");
  const storage = options.storage;
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const crypto = options.crypto ?? globalThis.crypto;
  if (!crypto?.subtle || typeof crypto.getRandomValues !== "function") throw new Error("Web Crypto is required.");
  const now = options.now ?? Date.now;
  const pendingKey = `shopper-login:${clientId}:pending`;
  const tokensKey = `shopper-login:${clientId}:tokens`;

  const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challengeOf = async (verifier: string) =>
    base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));

  async function post(path: string, form: Record<string, string>): Promise<{ status: number; body: Record<string, unknown> }> {
    let res: Response;
    try {
      res = await doFetch(`${authUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
        body: new URLSearchParams(form).toString(),
        credentials: "omit",
        cache: "no-store",
      });
    } catch (err) {
      throw new ShopperLoginError("unavailable", "The sign-in service could not be reached.", err instanceof Error ? err.message : undefined);
    }
    const text = await res.text();
    return { status: res.status, body: parseJson<Record<string, unknown>>(text) ?? {} };
  }

  function tokensFrom(body: Record<string, unknown>, previousRefresh: string | null): ShopperTokens {
    const { access_token, token_type, expires_in, refresh_token, scope } = body;
    if (typeof access_token !== "string" || !access_token || String(token_type).toLowerCase() !== "bearer" || typeof expires_in !== "number" || !(expires_in > 0)) {
      throw new ShopperLoginError("invalid_response", "The sign-in service answered with no usable token.");
    }
    return {
      accessToken: access_token,
      expiresAt: now() + expires_in * 1000,
      refreshToken: typeof refresh_token === "string" && refresh_token ? refresh_token : previousRefresh,
      scopes: typeof scope === "string" ? scope.split(" ").filter(Boolean) : [],
    };
  }

  const readTokens = async () => parseJson<ShopperTokens>(await storage.get(tokensKey));

  let refreshing: Promise<ShopperTokens | null> | null = null;

  /** Exchange the refresh token once; concurrent callers share the call (a rotated token is single-use). */
  function refresh(): Promise<ShopperTokens | null> {
    refreshing ??= (async () => {
      try {
        const held = await readTokens();
        if (!held?.refreshToken) return null;
        const { status, body } = await post("/oauth2/token", { grant_type: "refresh_token", refresh_token: held.refreshToken, client_id: clientId });
        if (status === 400 || status === 401) {
          await storage.remove(tokensKey);
          throw new ShopperLoginError("session_ended", "Sign in again.", typeof body.error === "string" ? body.error : undefined);
        }
        if (status !== 200) throw new ShopperLoginError("unavailable", "The sign-in service is unavailable.", String(status));
        const tokens = tokensFrom(body, held.refreshToken);
        await storage.set(tokensKey, JSON.stringify(tokens));
        return tokens;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  /** A current access token, refreshed when it is about to lapse; `null` when signed out. */
  async function accessToken(): Promise<string | null> {
    const held = await readTokens();
    if (!held) return null;
    if (held.expiresAt - EXPIRY_SKEW_MS > now()) return held.accessToken;
    return (await refresh())?.accessToken ?? null;
  }

  return {
    /** Create the PKCE verifier and state, keep them in storage, and return the URL to send the shopper to. */
    async startLogin(input: { returnTo?: string } = {}): Promise<{ url: string }> {
      const pending: PendingLogin = { state: random(), verifier: random(), returnTo: input.returnTo ?? null, createdAt: now() };
      await storage.set(pendingKey, JSON.stringify(pending));
      const url = new URL(`${authUrl}/oauth2/authorize`);
      url.search = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirect.href,
        scope: scopes.join(" "),
        state: pending.state,
        code_challenge: await challengeOf(pending.verifier),
        code_challenge_method: "S256",
      }).toString();
      return { url: url.href };
    },

    /** Finish a login on the return address: check state, exchange the code once, keep the tokens. */
    async handleCallback(callbackUrl: string | URL): Promise<{ returnTo: string | null; tokens: ShopperTokens }> {
      const url = new URL(String(callbackUrl));
      if (url.origin !== redirect.origin || url.pathname !== redirect.pathname) {
        throw new ShopperLoginError("redirect_mismatch", "This is not the registered return address.");
      }
      const pending = parseJson<PendingLogin>(await storage.get(pendingKey));
      // Single use: a replayed callback finds nothing to complete.
      await storage.remove(pendingKey);
      if (!pending?.state || !pending.verifier) throw new ShopperLoginError("login_not_started", "No sign-in is in progress.");
      if (url.searchParams.get("state") !== pending.state) throw new ShopperLoginError("state_mismatch", "This sign-in was not started here.");
      if (now() - pending.createdAt > PENDING_LOGIN_TTL_MS) throw new ShopperLoginError("login_expired", "This sign-in took too long. Start again.");
      const denied = url.searchParams.get("error");
      if (denied) throw new ShopperLoginError("authorization_denied", "Sign-in was not completed.", denied);
      const code = url.searchParams.get("code");
      if (!code) throw new ShopperLoginError("invalid_response", "The return address carried no code.");
      const { status, body } = await post("/oauth2/token", {
        grant_type: "authorization_code",
        code,
        redirect_uri: redirect.href,
        client_id: clientId,
        code_verifier: pending.verifier,
      });
      if (status !== 200) {
        throw new ShopperLoginError("token_exchange_failed", "Sign-in could not be completed. Start again.", typeof body.error === "string" ? body.error : String(status));
      }
      const tokens = tokensFrom(body, null);
      await storage.set(tokensKey, JSON.stringify(tokens));
      return { returnTo: pending.returnTo, tokens };
    },

    accessToken,
    refresh,

    /** The signed-in shopper, or `null` when signed out. */
    async getCustomer(): Promise<ShopperProfile | null> {
      const read = async (token: string) => {
        try {
          return await doFetch(`${authUrl}/oauth2/userinfo`, { headers: { authorization: `Bearer ${token}`, accept: "application/json" }, credentials: "omit", cache: "no-store" });
        } catch (err) {
          throw new ShopperLoginError("unavailable", "The sign-in service could not be reached.", err instanceof Error ? err.message : undefined);
        }
      };
      const token = await accessToken();
      if (!token) return null;
      let res = await read(token);
      if (res.status === 401) {
        const renewed = await refresh();
        if (!renewed) return null;
        res = await read(renewed.accessToken);
      }
      if (res.status !== 200) throw new ShopperLoginError("unavailable", "The shopper could not be read.", String(res.status));
      const body = parseJson<Record<string, unknown>>(await res.text()) ?? {};
      if (typeof body.sub !== "string" || !body.sub) throw new ShopperLoginError("invalid_response", "The sign-in service answered with no shopper.");
      return {
        sub: body.sub,
        ...(typeof body.name === "string" ? { name: body.name } : {}),
        ...(typeof body.email === "string" ? { email: body.email } : {}),
        ...(typeof body.email_verified === "boolean" ? { emailVerified: body.email_verified } : {}),
      };
    },

    /** Revoke the refresh token at the platform and forget the tokens; `revoked: false` when the platform could not be told. */
    async logout(): Promise<{ revoked: boolean }> {
      const held = await readTokens();
      await storage.remove(tokensKey);
      await storage.remove(pendingKey);
      const token = held?.refreshToken ?? held?.accessToken;
      if (!token) return { revoked: true };
      try {
        const { status } = await post("/oauth2/revoke", {
          token,
          token_type_hint: held?.refreshToken ? "refresh_token" : "access_token",
          client_id: clientId,
        });
        return { revoked: status === 200 };
      } catch {
        return { revoked: false };
      }
    },
  };
}

export type ShopperLogin = ReturnType<typeof createShopperLogin>;
