import { describe, expect, it } from "vitest";
import { memberChangeRefusal, parseMemberChange, parseRoleMapping, roleMismatch, type RoleMapping } from "./members";

const TEAM = "6f2a6a66-6ba5-49e3-aa1b-7996da42f10c";
const A = "100000000000000001";
const B = "100000000000000002";

describe("parseMemberChange", () => {
  it("accepts each action for a few people, deduplicated", () => {
    expect(parseMemberChange({ user_ids: [A, A, B], action: "team_set", team_id: TEAM, role: "lead" }))
      .toEqual({ userIds: [A, B], change: { action: "team_set", team_id: TEAM, role: "lead" } });
    expect(parseMemberChange({ user_ids: [A], action: "role_set", role: "MODERATOR", on: false }))
      .toEqual({ userIds: [A], change: { action: "role_set", role: "MODERATOR", on: false } });
    expect(parseMemberChange({ user_ids: [A], action: "leave" })).toEqual({ userIds: [A], change: { action: "leave" } });
  });

  it("refuses bad ids, too many people and unknown values", () => {
    expect(parseMemberChange({ user_ids: ["abc"], action: "leave" })).toHaveProperty("error");
    expect(parseMemberChange({ user_ids: [], action: "leave" })).toHaveProperty("error");
    expect(parseMemberChange({ user_ids: Array.from({ length: 51 }, (_, i) => `1000000000000000${String(i).padStart(2, "0")}`), action: "leave" })).toHaveProperty("error");
    expect(parseMemberChange({ user_ids: [A], action: "role_set", role: "OWNER", on: true })).toHaveProperty("error");
    expect(parseMemberChange({ user_ids: [A], action: "team_set", team_id: "games", role: "member" })).toHaveProperty("error");
    expect(parseMemberChange({ user_ids: [A], action: "nuke" })).toHaveProperty("error");
  });
});

describe("memberChangeRefusal", () => {
  const admin = { id: A, isOwner: false };
  const owner = { id: A, isOwner: true };
  const person = [{ id: B, isAdmin: false }];
  const anAdmin = [{ id: B, isAdmin: true }];

  it("lets an admin manage teams and moderators", () => {
    expect(memberChangeRefusal({ action: "team_set", team_id: TEAM, role: "member" }, admin, anAdmin)).toBeNull();
    expect(memberChangeRefusal({ action: "role_set", role: "MODERATOR", on: true }, admin, person)).toBeNull();
    expect(memberChangeRefusal({ action: "leave" }, admin, person)).toBeNull();
  });

  it("keeps ADMIN and sending admins away to the owner", () => {
    expect(memberChangeRefusal({ action: "role_set", role: "ADMIN", on: true }, admin, person)).toMatch(/Owner/);
    expect(memberChangeRefusal({ action: "leave" }, admin, anAdmin)).toMatch(/Owner/);
    expect(memberChangeRefusal({ action: "role_set", role: "ADMIN", on: false }, owner, anAdmin)).toBeNull();
  });

  it("never lets anyone change their own roles", () => {
    expect(memberChangeRefusal({ action: "role_set", role: "MODERATOR", on: false }, owner, [{ id: A, isAdmin: true }])).toMatch(/własnych/);
    expect(memberChangeRefusal({ action: "leave" }, owner, [{ id: A, isAdmin: true }])).toMatch(/własnych/);
  });
});

describe("roleMismatch", () => {
  const mappings: RoleMapping[] = [
    { discord_role_id: "1", team_id: TEAM, team_role: "member", global_role: null },
    { discord_role_id: "2", team_id: TEAM, team_role: "lead", global_role: null },
    { discord_role_id: "3", team_id: null, team_role: null, global_role: "MODERATOR" },
  ];
  const names = new Map([["1", "Games"], ["2", "Games Lead"], ["3", "Moderator"]]);

  it("reports what Discord lacks and what it has too much", () => {
    expect(roleMismatch({ teams: [{ team_id: TEAM, role: "lead" }], roles: [], discord_roles: ["Games", "Moderator"] }, mappings, names))
      .toEqual({ missing: ["Games Lead"], extra: ["Moderator"] });
  });

  it("is empty when both sides agree, and a lead also holds the members' role", () => {
    expect(roleMismatch({ teams: [{ team_id: TEAM, role: "lead" }], roles: ["MODERATOR"], discord_roles: ["Games", "Games Lead", "Moderator"] }, mappings, names))
      .toEqual({ missing: [], extra: [] });
  });
});

describe("parseRoleMapping", () => {
  it("takes a team place or a site role", () => {
    expect(parseRoleMapping({ discord_role_id: A, team_id: TEAM, team_role: "member" })).toEqual({ discord_role_id: A, team_id: TEAM, team_role: "member", global_role: null });
    expect(parseRoleMapping({ discord_role_id: A, global_role: "ADMIN" })).toEqual({ discord_role_id: A, team_id: null, team_role: null, global_role: "ADMIN" });
    expect(parseRoleMapping({ discord_role_id: A, global_role: "OWNER" })).toHaveProperty("error");
    expect(parseRoleMapping({ discord_role_id: "x", global_role: "ADMIN" })).toHaveProperty("error");
  });
});
