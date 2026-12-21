import { describe, expect, it } from "vitest";
import { economyErrorMessage, ownerOnly, parseAdjustment } from "./economy";

describe("parseAdjustment", () => {
  it("takes coins, PLN and flags with a reason", () => {
    expect(parseAdjustment({ field: "money", delta: "-500", reason: " Zwrot za błąd " })).toEqual({ field: "money", delta: -500, flag: null, reason: "Zwrot za błąd" });
    expect(parseAdjustment({ field: "pln_balance", delta: 12.5, reason: "Przelew" })).toMatchObject({ delta: 12.5 });
    expect(parseAdjustment({ field: "pln_balance", delta: 0.29, reason: "Przelew" })).toMatchObject({ delta: 0.29 });
    expect(parseAdjustment({ field: "vip_status", flag: true, reason: "Nagroda" })).toMatchObject({ flag: true, delta: null });
  });
  it("refuses no reason, zero, fractions of coins and too much", () => {
    expect(parseAdjustment({ field: "money", delta: 5, reason: "" })).toHaveProperty("error");
    expect(parseAdjustment({ field: "money", delta: 0, reason: "abc" })).toHaveProperty("error");
    expect(parseAdjustment({ field: "bank", delta: 1.5, reason: "abc" })).toHaveProperty("error");
    expect(parseAdjustment({ field: "pln_balance", delta: 0.001, reason: "abc" })).toHaveProperty("error");
    expect(parseAdjustment({ field: "pln_balance", delta: 20000, reason: "abc" })).toHaveProperty("error");
    expect(parseAdjustment({ field: "xp", delta: 5, reason: "abc" })).toHaveProperty("error");
    expect(parseAdjustment({ field: "vip_status", reason: "abc" })).toHaveProperty("error");
  });
  it("keeps PLN for the Owner and translates database errors", () => {
    expect(ownerOnly("pln_balance")).toBe(true);
    expect(ownerOnly("money")).toBe(false);
    expect(economyErrorMessage('P0001: insufficient_funds')).toMatch(/zera/);
    expect(economyErrorMessage("timeout")).toBeNull();
  });
});
