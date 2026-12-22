import type { ArcClient } from "@classytic/arc-next/client";
import { BaseApi } from "@classytic/arc-next/api";

/**
 * What one of the store's couriers knows of deliveries to a phone number. `none` is "no record", not "a good
 * customer"; `unavailable` says why it could not answer.
 */
export type CustomerHistory = { carrier: string } & (
  | {
      status: "known";
      /** Share of this number's parcels delivered, 0 to 100. */
      deliveredPercent: number;
      /** The courier's own parcel count or range. */
      parcels?: string;
      /** Merchants who reported this number to the courier. */
      reports?: number;
    }
  | { status: "none" }
  | {
      status: "unavailable";
      reason: "quota" | "unrecognised" | "account" | "courier_unavailable";
    }
);

export interface CourierConfig {
  carriers: string[];
  capabilities: Record<string, { customerHistory?: boolean }>;
}

/** `/logistics` for the selected store: its connected couriers and their number check. */
export function createMerchantCouriers(client: ArcClient) {
  const api = new BaseApi("logistics", {
    client,
    basePath: "",
    cache: "no-store",
  });
  return {
    couriers: {
      config: (signal?: AbortSignal) =>
        api.invokeRoute<CourierConfig>({
          method: "GET",
          path: "/config",
          options: { signal },
        }),
      /** Each call may spend the store's lookup quota at the courier: call it when a person asks. */
      async customerHistory(orderNumber: string) {
        const result = await api.invokeRoute<{ data: CustomerHistory[] }>({
          method: "GET",
          path: `/customer-history/${encodeURIComponent(orderNumber)}`,
        });
        return result.data;
      },
    },
  };
}
