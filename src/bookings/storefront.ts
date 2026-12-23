import type { BaseApi } from "@classytic/arc-next/api";
import type {
  BookingGuestCancel,
  BookingGuestReschedule,
  PublicBooking,
} from "@classytic/validation/booking";
import type {
  BookingAccess,
  BookingCommandOptions,
  BookingInput,
  BookingServicePage,
  BookingServiceListOptions,
  BookingSlotQuery,
  BookingSlots,
} from "./types.js";

/** Guest booking operations use the isolated storefront client, never merchant credentials. */
export function createStorefrontBookings(api: BaseApi) {
  const root = `${api.baseUrl}/bookings`;
  function key(options: BookingCommandOptions) {
    if (
      !options?.idempotencyKey ||
      options.idempotencyKey.length < 16 ||
      options.idempotencyKey.length > 200 ||
      options.idempotencyKey !== options.idempotencyKey.trim()
    ) {
      throw new Error(
        "Preserve an idempotencyKey of 16–200 characters for booking retries.",
      );
    }
    return options.idempotencyKey;
  }
  function access(value: BookingAccess) {
    if (!/^[a-f0-9]{24}$/.test(value.id) || !value.accessToken.trim())
      throw new Error("Booking access is required.");
    return `${root}/${encodeURIComponent(value.id)}`;
  }
  const servicesPage = ({
    page,
    limit,
    signal,
  }: BookingServiceListOptions = {}) => {
    const params = {
      ...(page !== undefined ? { page } : {}),
      ...(limit !== undefined ? { limit } : {}),
    };
    return api.request<BookingServicePage>("GET", `${root}/services`, {
      ...(page !== undefined || limit !== undefined ? { params } : {}),
      options: { cache: "no-store", signal },
    });
  };
  return {
    servicesPage,
    async services(options: BookingServiceListOptions = {}) {
      return (await servicesPage(options)).data;
    },
    slots: (query: BookingSlotQuery, options: { signal?: AbortSignal } = {}) =>
      api.request<BookingSlots>("GET", `${root}/slots`, {
        params: { ...query },
        options: { ...options, cache: "no-store" },
      }),
    create: (input: BookingInput, options: BookingCommandOptions) =>
      api.request<PublicBooking>("POST", root, {
        data: input,
        options: {
          cache: "no-store",
          signal: options.signal,
          headerOptions: { "Idempotency-Key": key(options) },
        },
      }),
    read: (value: BookingAccess, options: { signal?: AbortSignal } = {}) =>
      api.request<PublicBooking>("GET", access(value), {
        options: {
          ...options,
          cache: "no-store",
          headerOptions: { "x-order-access": value.accessToken },
        },
      }),
    /** Where the guest's own booking can move, at its own length: its present time counts as free. At most seven days at once. */
    moveSlots: (value: BookingAccess, range: { from: string; to: string }, options: { signal?: AbortSignal } = {}) =>
      api.request<BookingSlots>("GET", `${access(value)}/slots`, {
        params: { ...range },
        options: { ...options, cache: "no-store", headerOptions: { "x-order-access": value.accessToken } },
      }),
    /** Cancel at the revision the guest's page showed (`booking.revision`); a booking changed since answers 409 `booking.changed`. */
    cancel: (
      value: BookingAccess,
      input: BookingGuestCancel,
      options: BookingCommandOptions,
    ) =>
      api.request<PublicBooking>("POST", `${access(value)}/cancel`, {
        data: input,
        options: {
          cache: "no-store",
          signal: options.signal,
          headerOptions: {
            "x-order-access": value.accessToken,
            "Idempotency-Key": key(options),
          },
        },
      }),
    /** Move the booking to another start on the same resource at the quoted price (`slots()`'s `price.amount`). */
    reschedule: (
      value: BookingAccess,
      input: BookingGuestReschedule,
      options: BookingCommandOptions,
    ) =>
      api.request<PublicBooking>("POST", `${access(value)}/reschedule`, {
        data: input,
        options: {
          cache: "no-store",
          signal: options.signal,
          headerOptions: {
            "x-order-access": value.accessToken,
            "Idempotency-Key": key(options),
          },
        },
      }),
  };
}
