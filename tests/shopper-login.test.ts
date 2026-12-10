import { describe, expect, it, vi } from "vitest";
import { createShopperLogin, PENDING_LOGIN_TTL_MS, ShopperLoginError, type ShopperLoginStorage } from "../src/shopper/login.js";

const AUTH = "https://platform.test/api/auth";
const REDIRECT = "https://shop.test/auth/callback";

function memory(): ShopperLoginStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A fake platform: records every call; answers by path. */
function platform(answers: Partial<Record<string, (form: URLSearchParams, init: RequestInit) => Response | Promise<Response>>>) {
  const calls: Array<{ path: string; form: URLSearchParams; init: RequestInit }> = [];
  const fetch = vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
    const path = new URL(String(url)).pathname.replace("/api/auth", "");
    const form = new URLSearchParams(typeof init.body === "string" ? init.body : "");
    calls.push({ path, form, init });
    const answer = answers[path];
    if (!answer) throw new Error(`unexpected ${path}`);
    return answer(form, init);
  });
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch };
}

const issued = (n: number) => json(200, { access_token: `access-${n}`, token_type: "Bearer", expires_in: 900, refresh_token: `refresh-${n}`, scope: "openid profile email offline_access orders" });

async function signedIn(answers: Parameters<typeof platform>[0] = {}, clock = { t: 1_000_000 }) {
  const storage = memory();
  const live: Parameters<typeof platform>[0] = { "/oauth2/token": () => issued(1) };
  const server = platform(live);
  const login = createShopperLogin({ authUrl: AUTH, clientId: "store-a-client", redirectUri: REDIRECT, storage, fetch: server.fetch, now: () => clock.t });
  const { url } = await login.startLogin({ returnTo: "/account" });
  const state = new URL(url).searchParams.get("state")!;
  await login.handleCallback(`${REDIRECT}?code=the-code&state=${state}`);
  Object.assign(live, answers);
  server.calls.length = 0;
  return { login, storage, server, clock };
}

describe("shopper sign-in (PKCE)", () => {
  it("builds the authorize URL with PKCE S256 and state, and carries no secret", async () => {
    const storage = memory();
    const login = createShopperLogin({ authUrl: AUTH, clientId: "store-a-client", redirectUri: REDIRECT, storage, fetch: platform({}).fetch });
    const url = new URL((await login.startLogin()).url);
    expect(url.origin + url.pathname).toBe(`${AUTH}/oauth2/authorize`);
    const q = url.searchParams;
    expect(Object.fromEntries(q)).toMatchObject({ response_type: "code", client_id: "store-a-client", redirect_uri: REDIRECT, code_challenge_method: "S256", scope: "openid profile email offline_access orders" });
    expect(q.has("client_secret")).toBe(false);
    const pending = JSON.parse([...storage.data.values()][0]!);
    expect(pending.state).toBe(q.get("state"));
    expect(pending.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pending.verifier)));
    expect(q.get("code_challenge")).toBe(Buffer.from(digest).toString("base64url"));
    const again = new URL((await login.startLogin()).url).searchParams;
    expect(again.get("state")).not.toBe(q.get("state"));
  });

  it("exchanges the code once with the stored verifier and keeps the tokens in the caller's storage", async () => {
    const storage = memory();
    const server = platform({ "/oauth2/token": () => issued(1) });
    const login = createShopperLogin({ authUrl: AUTH, clientId: "store-a-client", redirectUri: REDIRECT, storage, fetch: server.fetch, now: () => 5_000 });
    const { url } = await login.startLogin({ returnTo: "/checkout" });
    const state = new URL(url).searchParams.get("state")!;
    const verifier = JSON.parse(storage.data.get("shopper-login:store-a-client:pending")!).verifier;
    const done = await login.handleCallback(`${REDIRECT}?code=the-code&state=${state}`);
    expect(done).toMatchObject({ returnTo: "/checkout", tokens: { accessToken: "access-1", refreshToken: "refresh-1", expiresAt: 5_000 + 900_000 } });
    expect(Object.fromEntries(server.calls[0]!.form)).toEqual({ grant_type: "authorization_code", code: "the-code", redirect_uri: REDIRECT, client_id: "store-a-client", code_verifier: verifier });
    expect(server.calls[0]!.init.credentials).toBe("omit");
    expect(await login.accessToken()).toBe("access-1");
    await expect(login.handleCallback(`${REDIRECT}?code=the-code&state=${state}`)).rejects.toMatchObject({ code: "login_not_started" });
  });

  it("refuses a forged state, a foreign return address, a denial and a stale login", async () => {
    const clock = { t: 0 };
    const storage = memory();
    const login = createShopperLogin({ authUrl: AUTH, clientId: "c", redirectUri: REDIRECT, storage, fetch: platform({ "/oauth2/token": () => issued(1) }).fetch, now: () => clock.t });
    const start = async () => new URL((await login.startLogin()).url).searchParams.get("state")!;
    await start();
    await expect(login.handleCallback(`${REDIRECT}?code=x&state=forged`)).rejects.toMatchObject({ code: "state_mismatch" });
    await start();
    await expect(login.handleCallback(`https://evil.test/auth/callback?code=x&state=y`)).rejects.toMatchObject({ code: "redirect_mismatch" });
    let state = await start();
    await expect(login.handleCallback(`${REDIRECT}?error=access_denied&state=${state}`)).rejects.toMatchObject({ code: "authorization_denied", detail: "access_denied" });
    state = await start();
    clock.t += PENDING_LOGIN_TTL_MS + 1;
    await expect(login.handleCallback(`${REDIRECT}?code=x&state=${state}`)).rejects.toBeInstanceOf(ShopperLoginError);
    expect(storage.data.has("shopper-login:c:tokens")).toBe(false);
  });

  it("refreshes a lapsing token once for concurrent callers and keeps the rotated refresh token", async () => {
    const { login, storage, server, clock } = await signedIn({ "/oauth2/token": () => issued(2) });
    clock.t += 900_000;
    const [a, b] = await Promise.all([login.accessToken(), login.accessToken()]);
    expect([a, b]).toEqual(["access-2", "access-2"]);
    expect(server.calls.filter((c) => c.path === "/oauth2/token")).toHaveLength(1);
    expect(Object.fromEntries(server.calls[0]!.form)).toEqual({ grant_type: "refresh_token", refresh_token: "refresh-1", client_id: "store-a-client" });
    expect(JSON.parse(storage.data.get("shopper-login:store-a-client:tokens")!).refreshToken).toBe("refresh-2");
  });

  it("a refused refresh ends the session and forgets the tokens", async () => {
    const { login, storage, clock } = await signedIn({ "/oauth2/token": () => json(400, { error: "invalid_grant" }) });
    clock.t += 900_000;
    await expect(login.accessToken()).rejects.toMatchObject({ code: "session_ended", detail: "invalid_grant" });
    expect(storage.data.has("shopper-login:store-a-client:tokens")).toBe(false);
    expect(await login.accessToken()).toBeNull();
  });

  it("reads the current shopper with the bearer token, refreshing once on a 401", async () => {
    let first = true;
    const { login, server } = await signedIn({
      "/oauth2/token": () => issued(3),
      "/oauth2/userinfo": (_f, init) => {
        if (first) { first = false; return json(401, { error: "invalid_token" }); }
        expect(new Headers(init.headers).get("authorization")).toBe("Bearer access-3");
        return json(200, { sub: "pairwise-sub", name: "Ann", email: "ann@example.com", email_verified: true });
      },
    });
    expect(await login.getCustomer()).toEqual({ sub: "pairwise-sub", name: "Ann", email: "ann@example.com", emailVerified: true });
    expect(server.calls.map((c) => c.path)).toEqual(["/oauth2/userinfo", "/oauth2/token", "/oauth2/userinfo"]);
  });

  it("logout revokes the refresh token and forgets everything, even when the platform cannot be reached", async () => {
    const { login, storage, server } = await signedIn({ "/oauth2/revoke": () => new Response(null, { status: 200 }) });
    expect(await login.logout()).toEqual({ revoked: true });
    expect(Object.fromEntries(server.calls[0]!.form)).toEqual({ token: "refresh-1", token_type_hint: "refresh_token", client_id: "store-a-client" });
    expect(storage.data.size).toBe(0);
    expect(await login.getCustomer()).toBeNull();

    const offline = await signedIn({ "/oauth2/revoke": () => { throw new TypeError("network down"); } });
    expect(await offline.login.logout()).toEqual({ revoked: false });
    expect(offline.storage.data.size).toBe(0);
  });

  it("refuses an insecure platform address and a missing openid scope", () => {
    const base = { clientId: "c", redirectUri: REDIRECT, storage: memory() };
    expect(() => createShopperLogin({ ...base, authUrl: "http://platform.test/api/auth" })).toThrow(/HTTPS/);
    expect(() => createShopperLogin({ ...base, authUrl: AUTH, scopes: ["orders"] })).toThrow(/openid/);
    expect(() => createShopperLogin({ ...base, authUrl: "http://localhost:8040/api/auth" })).not.toThrow();
  });
});
