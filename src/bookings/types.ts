import type { PriceDisplay } from "@classytic/validation/booking";

export interface BookingService {
  id: string;
  slug: string;
  name: string;
  description: string;
  durationMinutes: number;
  /** How many lengths one booking may take in a row (a pitch for 1 to 3 hours); absent is one. */
  maxConsecutive?: number;
  price: { amount: number; currency: string };
  /** `from`: `price` is the lowest; `on_request`: `price` is zero and is never shown. Absent: `price` is exact. */
  priceDisplay?: Exclude<PriceDisplay, "exact">;
  payment:
    | { mode: "none" | "pay_later" | "full_payment" }
    | { mode: "deposit"; deposit: { amount: number; currency: string } };
  categorySlug?: string;
  /** Featured picture first. */
  images?: Array<{ url: string; alt?: string }>;
  /** The price before a reduction; sent only when higher than `price`. */
  compareAtPrice?: { amount: number; currency: string };
}
export interface BookingServicePage {
  /** Rolling booking window in days, supplied by hosts with booking settings. */
  horizonDays?: number;
  data: BookingService[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  hasNext: boolean;
}
export interface BookingServiceListOptions {
  page?: number;
  limit?: number;
  signal?: AbortSignal;
}

export interface BookingSlotQuery {
  serviceId: string;
  from: string;
  to: string;
  /** How many of the service's lengths in a row; each slot then ends that much later and `price` is for all of them. */
  consecutive?: number;
}
export interface BookingSlots {
  service: BookingService;
  resources: Array<{
    resourceRef: string;
    resourceName?: string;
    timezone: string;
    /** `price` is what booking that slot costs: a time-priced service varies by slot. Send it as `expectedPriceMinor`. */
    slots: Array<{
      startsAt: string;
      endsAt: string;
      remaining?: number;
      price: { amount: number; currency: string };
    }>;
  }>;
}
export interface BookingInput {
  serviceId: string;
  /** Who or what the guest picked; absent: anyone, and the server gives the first one free. */
  resourceRef?: string;
  startsAt: string;
  /** How many of the service's lengths in a row, as asked of `slots()`; absent is one. */
  consecutive?: number;
  /** The chosen slot's `price.amount` from `slots()`; a different amount refuses (`booking.price_changed`). */
  expectedPriceMinor: number;
  customer: { name: string; phone: string; email?: string };
}
/** A guest's booking as the public routes answer it (create, read, cancel, reschedule), and its states. */
export type {
  BookingStatus,
  PublicBooking,
} from "@classytic/validation/booking";
export interface BookingAccess {
  id: string;
  accessToken: string;
}
export interface BookingCommandOptions {
  idempotencyKey: string;
  signal?: AbortSignal;
}
