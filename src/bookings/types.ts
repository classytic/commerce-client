export interface BookingService {
  id: string;
  slug: string;
  name: string;
  description: string;
  durationMinutes: number;
  price: { amount: number; currency: string };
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
  resourceRef: string;
  startsAt: string;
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
