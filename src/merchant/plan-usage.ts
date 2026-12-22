import type { ArcClient } from "@classytic/arc-next/client";
import { BaseApi } from "@classytic/arc-next/api";

/** `open` below the warning share, `warning` from it, `grace` past the allowance, `closed` at allowance + grace. */
export type PlanUsageState = "open" | "warning" | "grace" | "closed";

/** One plan meter for the selected store this period (`@spinekit/core/access/quota-usage`). */
export interface PlanUsage {
  meter: string;
  allowance: number;
  grace: number;
  used: number;
  state: PlanUsageState;
  /** `YYYY-MM` for a monthly meter; empty for a lifetime one. */
  period: string;
}

/** `GET /plan-usage`: every plan meter of the selected store. */
export function createMerchantPlanUsage(client: ArcClient) {
  const api = new BaseApi("plan-usage", {
    client,
    basePath: "",
    cache: "no-store",
  });
  return {
    planUsage: {
      current: (signal?: AbortSignal) =>
        api.invokeRoute<PlanUsage[]>({
          method: "GET",
          path: "/",
          options: { signal },
        }),
    },
  };
}
