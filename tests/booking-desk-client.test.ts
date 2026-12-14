/**
 * The merchant booking desk (`slots`, `day`, `book`, `reschedule`, `collect`) and the guest `reschedule` on the wire:
 * each write sends the caller's `Idempotency-Key`, refuses a missing or unstable one before fetching (rule
 * deterministic-ids), and does not compile without one (`@ts-expect-error`).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { configureAuth, configureClient } from "@classytic/arc-next/client";
import type {
  BookingCollect,
  BookingGuestReschedule,
  BookingReschedule,
  StaffBooking,
} from "@classytic/validation/booking";
import { createMerchantBookingsClient } from "../src/bookings/merchant.js";
import { createStorefrontClient } from "../src/storefront/client.js";

afterEach(() => {
  configureAuth({ getToken: () => null, getOrgId: () => null });
  configureClient({ baseUrl: "", basePath: "/api/v1" });
});

const KEY = "desk-intent-0001-booking";
const PRODUCT = "64c000000000000000000011";
const book: StaffBooking = {
  selections: [
    {
      productId: PRODUCT,
      mode: "slot",
      startsAt: "2026-12-20T04:00:00.000Z",
      endsAt: "2026-12-20T05:00:00.000Z",
      expectedPriceMinor: 150_000,
    },
  ],
  customer: { name: "Nusrat Jahan", phone: "+8801711000000" },
  payment: { mode: "pay_at_venue" },
};
const move: BookingReschedule = {
  startsAt: "2026-12-21T04:00:00.000Z",
  endsAt: "2026-12-21T05:00:00.000Z",
  expectedPriceMinor: 180_000,
  expectedRevision: 2,
};
const pay: BookingCollect = { amountMinor: 75_000, method: "card" };

function merchant() {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ data: [] }),
  );
  const client = createMerchantBookingsClient({
    apiUrl: "https://api.test/api/v1",
    token: "merchant",
    organizationId: "salon-one",
    fetch,
  });
  return { fetch, bookings: client.bookings };
}

describe("the merchant booking desk", () => {
  it("reads slots, the day board and the bookable services with their query, scoped to the store", async () => {
    const { fetch, bookings } = merchant();
    await bookings.slots({
      start: "2026-12-20T00:00:00.000Z",
      end: "2026-12-21T00:00:00.000Z",
      productRef: PRODUCT,
    });
    await bookings.day({ date: "2026-12-20" });
    const slots = new URL(fetch.mock.calls[0]![0]);
    expect(slots.pathname).toBe("/api/v1/reservations/slots");
    expect(slots.searchParams.get("productRef")).toBe(PRODUCT);
    const day = new URL(fetch.mock.calls[1]![0]);
    expect(day.pathname).toBe("/api/v1/reservations/day");
    expect(day.searchParams.get("date")).toBe("2026-12-20");
    await bookings.services({ limit: 50 });
    const services = new URL(fetch.mock.calls[2]![0]);
    expect(services.pathname).toBe("/api/v1/reservations/services");
    expect(services.searchParams.get("limit")).toBe("50");
    for (const [, init] of fetch.mock.calls)
      expect(new Headers(init.headers).get("x-organization-id")).toBe(
        "salon-one",
      );
  });

  it("books, reschedules and collects with the caller's key", async () => {
    const { fetch, bookings } = merchant();
    await bookings.book(book, KEY);
    await bookings.reschedule("r-1", move, `${KEY}-move`);
    await bookings.collect("r-1", pay, `${KEY}-pay`);
    const [booked, moved, paid] = fetch.mock.calls;
    expect(new URL(booked![0]).pathname).toBe("/api/v1/reservations/book");
    expect(booked![1].method).toBe("POST");
    expect(JSON.parse(String(booked![1].body))).toEqual(book);
    expect(new Headers(booked![1].headers).get("idempotency-key")).toBe(KEY);
    expect(new URL(moved![0]).pathname).toBe("/api/v1/reservations/r-1/action");
    expect(JSON.parse(String(moved![1].body))).toEqual({
      action: "reschedule",
      ...move,
    });
    expect(new Headers(moved![1].headers).get("idempotency-key")).toBe(
      `${KEY}-move`,
    );
    expect(JSON.parse(String(paid![1].body))).toEqual({
      action: "collect",
      ...pay,
    });
    expect(new Headers(paid![1].headers).get("idempotency-key")).toBe(
      `${KEY}-pay`,
    );
  });

  it("refuses a missing, short or padded key before fetching", () => {
    const { fetch, bookings } = merchant();
    for (const bad of ["", "short-key", ` ${KEY}`, "x".repeat(201)]) {
      expect(() => bookings.book(book, bad)).toThrow("idempotency");
      expect(() => bookings.reschedule("r-1", move, bad)).toThrow(
        "idempotency",
      );
      expect(() => bookings.collect("r-1", pay, bad)).toThrow("idempotency");
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("cancels with the staff's reason under the caller's key, refusing a missing key", async () => {
    const { fetch, bookings } = merchant();
    await bookings.cancel(
      "r-1",
      { reason: "Guest called to cancel", expectedRevision: 5 },
      `${KEY}-cancel`,
    );
    const [url, init] = fetch.mock.calls[0]!;
    expect(new URL(url).pathname).toBe("/api/v1/reservations/r-1/action");
    expect(JSON.parse(String(init.body))).toEqual({
      action: "cancel",
      reason: "Guest called to cancel",
      expectedRevision: 5,
    });
    expect(new Headers(init.headers).get("idempotency-key")).toBe(
      `${KEY}-cancel`,
    );
    expect(() => bookings.cancel("r-1", { expectedRevision: 5 }, "")).toThrow("idempotency");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("sends a staff verb with the revision the person saw", async () => {
    const { fetch, bookings } = merchant();
    await bookings.action("r-1", "check_in", `${KEY}-seat`, {
      expectedRevision: 3,
    });
    await bookings.action("r-1", "no_show", `${KEY}-noshow`, {
      expectedRevision: 4,
    });
    expect(JSON.parse(String(fetch.mock.calls[0]![1].body))).toEqual({
      action: "check_in",
      expectedRevision: 3,
    });
    expect(JSON.parse(String(fetch.mock.calls[1]![1].body))).toEqual({
      action: "no_show",
      expectedRevision: 4,
    });
  });

  it("does not compile a write without a key", () => {
    const { bookings } = merchant();
    const typeOnly = () => {
      // @ts-expect-error a booking write takes its idempotency key
      void bookings.cancel("r-1", {});
      // @ts-expect-error a desk verb takes its idempotency key
      void bookings.action("r-1", "check_in");
      // @ts-expect-error a staff verb names the revision the person saw
      void bookings.action("r-1", "check_in", KEY);
      // @ts-expect-error a booking write takes its idempotency key
      void bookings.book(book);
      // @ts-expect-error a booking write takes its idempotency key
      void bookings.reschedule("r-1", move);
      // @ts-expect-error a booking write takes its idempotency key
      void bookings.collect("r-1", pay);
    };
    expect(typeof typeOnly).toBe("function");
  });
});

describe("the guest reschedule", () => {
  const access = {
    id: "507f1f77bcf86cd799439012",
    accessToken: "guest-booking-token",
  };
  const guestMove: BookingGuestReschedule = {
    startsAt: "2026-12-21T04:00:00.000Z",
    expectedPriceMinor: 65_000,
    expectedRevision: 1,
  };

  it("posts the new start with the booking's access and the caller's key, never merchant credentials", async () => {
    configureAuth({
      getToken: () => "merchant-secret",
      getOrgId: () => "other-tenant",
    });
    const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ id: access.id }),
    );
    const c = createStorefrontClient({
      apiUrl: "https://api.test/api/v1",
      store: "salon-a",
      fetch,
    });
    await c.bookings.reschedule(access, guestMove, {
      idempotencyKey: "stable-booking-move-001",
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(
      `https://api.test/api/v1/storefront/salon-a/bookings/${access.id}/reschedule`,
    );
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual(guestMove);
    const headers = new Headers(init.headers);
    expect(headers.get("idempotency-key")).toBe("stable-booking-move-001");
    expect(headers.get("x-order-access")).toBe(access.accessToken);
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("x-organization-id")).toBeNull();
  });

  it("refuses a missing key before fetching, and does not compile without one", () => {
    const fetch = vi.fn();
    const c = createStorefrontClient({
      apiUrl: "https://api.test/api/v1",
      store: "salon-a",
      fetch,
    });
    expect(() =>
      c.bookings.reschedule(access, guestMove, { idempotencyKey: "" }),
    ).toThrow("idempotencyKey");
    expect(fetch).not.toHaveBeenCalled();
    const typeOnly = () => {
      // @ts-expect-error the guest reschedule takes its idempotency key
      void c.bookings.reschedule(access, guestMove);
    };
    expect(typeof typeOnly).toBe("function");
  });
});
