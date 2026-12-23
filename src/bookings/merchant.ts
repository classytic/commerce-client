import { BaseApi } from "@classytic/arc-next/api";
import {
  createMerchantTransport,
  type MerchantClientOptions,
} from "../transport/merchant.js";
import type { ProductInput } from "../merchant/types.js";
import type {
  Booked,
  BookingCalendar,
  BookingCalendarQuery,
  BookingReport,
  BookingReportQuery,
  BookingCancel,
  BookingCheckOut,
  BookingCollect,
  BookingCollected,
  BookingDay,
  BookingDayQuery,
  BookingReschedule,
  BookingReservation,
  BookingServices,
  BookingServicesQuery,
  BookingSetPrice,
  BookingSlotGrid,
  BookingStatus,
  BookingSlotsQuery,
  BookingStaffAction,
  PriceDisplay,
  StaffBooking,
} from "@classytic/validation/booking";

export interface ServiceInput extends Omit<
  ProductInput,
  "productType" | "inventory" | "variants" | "variationAttributes"
> {
  productType: "service";
  inventory: { stockTracked: false };
  shipping: { requiresShipping: false };
  /** `priceDisplay` absent: the price is exact. `on_request` is stored with a zero price and no `compareAtPrice`. */
  typeData: {
    durationMinutes: number;
    /** How many lengths one booking may take in a row; absent is one. */
    maxConsecutive?: number;
    paymentMode: "pay_later";
    priceDisplay?: PriceDisplay;
  };
}
export interface MerchantService extends ServiceInput {
  _id: string;
}
export interface ScheduleWindow {
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
}
export interface ResourceSchedule {
  weekly: ScheduleWindow[];
  exceptions: Array<{
    date: string;
    windows: Array<{ startMinute: number; endMinute: number }>;
  }>;
}
export interface BookableResourceInput {
  code: string;
  name: string;
  productRefs: string[];
  capacityMode: "exclusive";
  slotGridMinutes: number;
  timezone: string;
  operationalStatus: "active" | "inactive";
  /** The store member this column is (their user id): recorded as who did its bookings. Empty unlinks. */
  memberRef?: string;
}
export interface BookableResource extends BookableResourceInput {
  __v: number;
  _id: string;
  schedule: ResourceSchedule;
}
export type BookingOperation = "check_in" | "check_out" | "no_show" | "cancel";
export interface MerchantBooking {
  _id: string;
  reservationNumber: string;
  status: BookingStatus;
  /** The booking's revision; a staff verb sends it back as `expectedRevision`. */
  revision: NonNullable<BookingReservation["revision"]>;
  guestName?: string;
  metadata?: {
    serviceName?: string;
    customer?: { name: string; phone: string; email?: string };
  };
  orderNumber?: string;
  lines: Array<{
    resourceCode: string;
    productRef?: string;
    period: { start: string; end: string };
  }>;
  /** Only display operations supplied by the server; absent means read-only. */
  permittedActions?: BookingOperation[];
}

/** What `collect` answers: the booking, and what the collect left on its order. */
export type MerchantBookingCollected = BookingReservation & {
  collected: BookingCollected;
};

/** A booking write's key: the caller's, kept for its retries; the client mints none. */
function commandKey(idempotencyKey: string) {
  if (
    !idempotencyKey ||
    idempotencyKey.length < 16 ||
    idempotencyKey.length > 200 ||
    idempotencyKey !== idempotencyKey.trim()
  )
    throw new Error(
      "Preserve a booking operation idempotency key for retries.",
    );
  return { headerOptions: { "Idempotency-Key": idempotencyKey } };
}

function resourceId(value: string) {
  if (!value || value === "." || value === "..")
    throw new Error("A resource identifier is required.");
  return encodeURIComponent(value);
}

/** Optional merchant booking management captures one authenticated store. */
export function createMerchantBookingsClient(options: MerchantClientOptions) {
  const client = createMerchantTransport(options);
  const config = { client, basePath: "", cache: "no-store" as const };
  const services = new BaseApi<
    MerchantService,
    ServiceInput,
    Partial<ServiceInput>
  >("products", config);
  const resources = new BaseApi<
    BookableResource,
    BookableResourceInput,
    Partial<BookableResourceInput>
  >("bookable-resources", config);
  const bookings = new BaseApi<MerchantBooking>("reservations", config);
  return {
    services,
    resources: Object.assign(resources, {
      setSchedule: (
        id: string,
        schedule: ResourceSchedule,
        expectedVersion: number,
      ) =>
        resources.invokeRoute<BookableResource>({
          method: "POST",
          path: `/${resourceId(id)}/action`,
          data: { action: "set_schedule", ...schedule, expectedVersion },
        }),
    }),
    bookings: Object.assign(bookings, {
      /** A staff verb with the revision the person saw (`row.revision`); a booking changed since answers 409 `booking.changed`. */
      action: (
        id: string,
        action: BookingOperation,
        idempotencyKey: string,
        body: BookingStaffAction | BookingCheckOut,
      ) =>
        bookings.invokeRoute<MerchantBooking>({
          method: "POST",
          path: `/${resourceId(id)}/action`,
          data: { action, ...body },
          options: commandKey(idempotencyKey),
        }),
      /** Cancel with the staff's reason; `action(id, "cancel", key)` cancels without one. */
      cancel: (id: string, body: BookingCancel, idempotencyKey: string) =>
        bookings.invokeRoute<MerchantBooking>({
          method: "POST",
          path: `/${resourceId(id)}/action`,
          data: { action: "cancel", ...body },
          options: commandKey(idempotencyKey),
        }),
      /** Free slots in a range; each slot priced when `productRef` names a service. */
      slots: (query: BookingSlotsQuery) =>
        bookings.invokeRoute<BookingSlotGrid>({
          method: "GET",
          path: "/slots",
          params: { ...query },
        }),
      /** The branch's bookable services, each with its booking block (mode, resources, payment); a page of at most 100. */
      services: (query: BookingServicesQuery = {}) =>
        bookings.invokeRoute<BookingServices>({
          method: "GET",
          path: "/services",
          params: { ...query },
        }),
      /** One business day's resources, opening hours and bookings. */
      day: (query: BookingDayQuery) =>
        bookings.invokeRoute<BookingDay>({
          method: "GET",
          path: "/day",
          params: { ...query },
        }),
      /** How many bookings each business day holds, and how many still need a price; at most 42 days. */
      calendar: (query: BookingCalendarQuery) =>
        bookings.invokeRoute<BookingCalendar>({
          method: "GET",
          path: "/calendar",
          params: { ...query },
        }),
      /** How full each person or place was, at which hours, and how bookings ended; at most 92 days. */
      report: (query: BookingReportQuery, { signal }: { signal?: AbortSignal } = {}) =>
        bookings.invokeRoute<BookingReport>({
          method: "GET",
          path: "/report",
          params: { ...query },
          options: { signal },
        }),
      /** The final price of a booking, agreed with the customer; later moves keep it. */
      setPrice: (id: string, body: BookingSetPrice, idempotencyKey: string) =>
        bookings.invokeRoute<BookingReservation>({
          method: "POST",
          path: `/${resourceId(id)}/action`,
          data: { action: "set_price", ...body },
          options: commandKey(idempotencyKey),
        }),
      /** Book for a customer; a replay of `idempotencyKey` answers the same booking. */
      book: (body: StaffBooking, idempotencyKey: string) =>
        bookings.invokeRoute<Booked>({
          method: "POST",
          path: "/book",
          data: body,
          options: commandKey(idempotencyKey),
        }),
      /** Move a confirmed booking; a different server price is refused (409 `booking.price_changed`). */
      reschedule: (
        id: string,
        body: BookingReschedule,
        idempotencyKey: string,
      ) =>
        bookings.invokeRoute<BookingReservation>({
          method: "POST",
          path: `/${resourceId(id)}/action`,
          data: { action: "reschedule", ...body },
          options: commandKey(idempotencyKey),
        }),
      /** Take money against the booking's order. */
      collect: (id: string, body: BookingCollect, idempotencyKey: string) =>
        bookings.invokeRoute<MerchantBookingCollected>({
          method: "POST",
          path: `/${resourceId(id)}/action`,
          data: { action: "collect", ...body },
          options: commandKey(idempotencyKey),
        }),
    }),
  };
}
