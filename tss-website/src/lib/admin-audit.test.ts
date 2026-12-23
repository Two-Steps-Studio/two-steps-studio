import { describe, expect, it } from "vitest";
import { auditKindFilter, isAuditKind } from "./admin-audit";

describe("audit filter", () => {
  it("builds one or() term per prefix", () => {
    expect(auditKindFilter("economy")).toBe("action.like.economy.*,action.like.user.update*");
  });
  it("accepts only known kinds", () => {
    expect(isAuditKind("people")).toBe(true);
    expect(isAuditKind("toString")).toBe(false);
    expect(isAuditKind(null)).toBe(false);
  });
});
