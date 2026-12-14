import type { BaseApi } from "@classytic/arc-next/api";
import {
  salesByStaffQuerySchema,
  type SalesByStaffAnswer,
  type SalesByStaffQuery,
} from "@classytic/validation/attribution";
import type {
  AnalyticsWindow,
  MerchantOverview,
  MerchantOrder,
} from "./types.js";

/** The server's sales rows (`@spinekit/order` aggregations): integer minor units, sales excluding VAT. */
interface KpiRow {
  orderCount: number;
  salesGross: number;
  salesTax: number;
  salesNet: number;
  refundedNet: number;
  netAfterRefunds: number;
  avgOrderNet: number | null;
  uniqueCustomers: number;
  pendingOrders: number;
  pendingNet: number;
  fulfilledOrders: number;
  fulfilledNet: number;
  canceledOrders: number;
  canceledGross: number;
}
interface StatusRow {
  status: string;
  orderCount: number;
  salesGross: number;
  salesNet: number;
}

const EMPTY: MerchantOverview["summary"] = {
  orderCount: 0,
  salesGross: 0,
  salesTax: 0,
  salesNet: 0,
  refundedNet: 0,
  netAfterRefunds: 0,
  averageOrderNet: 0,
  uniqueCustomers: 0,
  pendingOrders: 0,
  pendingNet: 0,
  fulfilledOrders: 0,
  fulfilledNet: 0,
  canceledOrders: 0,
  canceledGross: 0,
};

export function createMerchantAnalytics(orders: BaseApi<MerchantOrder>) {
  return {
    analytics: {
      async overview(
        window: AnalyticsWindow,
        options: { signal?: AbortSignal } = {},
      ): Promise<MerchantOverview> {
        const from = new Date(window.from);
        const to = new Date(window.to);
        if (
          !Number.isFinite(from.getTime()) ||
          !Number.isFinite(to.getTime()) ||
          to <= from ||
          to.getTime() - from.getTime() > 92 * 86_400_000
        )
          throw new Error(
            "Choose a valid analytics window of at most 92 days.",
          );
        const params = {
          "placedAt[gte]": from.toISOString(),
          "placedAt[lt]": to.toISOString(),
        };
        const [kpi, byStatus] = await Promise.all([
          orders.invokeRoute<{ rows: KpiRow[] }>({
            method: "GET",
            path: "/aggregations/kpiSummary",
            params,
            options,
          }),
          orders.invokeRoute<{ rows: StatusRow[] }>({
            method: "GET",
            path: "/aggregations/revenueByStatus",
            params,
            options,
          }),
        ]);
        const row = kpi.rows[0];
        const summary: MerchantOverview["summary"] = row
          ? {
              orderCount: row.orderCount,
              salesGross: row.salesGross,
              salesTax: row.salesTax,
              salesNet: row.salesNet,
              refundedNet: row.refundedNet,
              netAfterRefunds: row.netAfterRefunds,
              averageOrderNet:
                row.avgOrderNet === null ? 0 : Math.round(row.avgOrderNet),
              uniqueCustomers: row.uniqueCustomers,
              pendingOrders: row.pendingOrders,
              pendingNet: row.pendingNet,
              fulfilledOrders: row.fulfilledOrders,
              fulfilledNet: row.fulfilledNet,
              canceledOrders: row.canceledOrders,
              canceledGross: row.canceledGross,
            }
          : EMPTY;
        const statuses = byStatus.rows.map(
          ({ status, orderCount, salesGross, salesNet }) => ({
            status,
            orderCount,
            salesGross,
            salesNet,
          }),
        );
        return { summary, statuses };
      },
      /** Sales excluding VAT credited to each sales-team member and the services each performed; the `memberRef: null` row is what no team claims. A window the server refuses (inverted, over 92 days) is refused here first. */
      async salesByStaff(
        query: SalesByStaffQuery,
        options: { signal?: AbortSignal } = {},
      ): Promise<SalesByStaffAnswer> {
        const params = salesByStaffQuerySchema.parse(query);
        return orders.invokeRoute<SalesByStaffAnswer>({
          method: "GET",
          path: "/aggregations/salesByStaff",
          params: { ...params },
          options,
        });
      },
    },
  };
}
