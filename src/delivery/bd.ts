/**
 * `@classytic/commerce-client/bd`: Bangladesh's delivery region tree as a BD server serves it
 * (`@spinekit/logistics-bd/storefront`): districts at the top (code = the bd-areas district id),
 * each district's areas under it (code = the area's `internalId`).
 */
import type { DeliveryRegion } from "./types.js";

export const BD_DELIVERY_COUNTRY = "BD";

/** The region code of a bd-areas area. */
export function bdAreaRegion(internalId: number): string {
  if (!Number.isSafeInteger(internalId) || internalId <= 0) throw new Error(`Not a bd-areas area id: ${internalId}`);
  return String(internalId);
}

/** The bd-areas area id of an area region; `null` for a district (a top-level region). */
export function bdAreaIdOf(region: DeliveryRegion): number | null {
  if (region.parent === null) return null;
  const id = Number(region.code);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`Not a bd-areas area region: ${region.code}`);
  return id;
}
