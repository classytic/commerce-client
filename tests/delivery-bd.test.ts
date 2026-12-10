import { describe, expect, it } from "vitest";
import { bdAreaIdOf, bdAreaRegion } from "../src/delivery/bd.js";

describe("Bangladesh delivery region codes", () => {
  it("round-trips an area id and refuses a district or a non-id", () => {
    expect(bdAreaRegion(1206)).toBe("1206");
    expect(bdAreaIdOf({ code: "1206", label: "100 Feet Road", parent: "dhaka" })).toBe(1206);
    expect(bdAreaIdOf({ code: "dhaka", label: "Dhaka", parent: null })).toBeNull();
    expect(() => bdAreaRegion(0)).toThrow(/area id/);
    expect(() => bdAreaIdOf({ code: "gulshan", label: "Gulshan", parent: "dhaka" })).toThrow(/area region/);
  });
});
