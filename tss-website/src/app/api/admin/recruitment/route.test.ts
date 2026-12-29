// Applicants' personal data: a team lead reads and changes only applications
// to the department they lead.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, type Row } from "@/lib/fake-postgrest";

const state = vi.hoisted(() => ({ db: null as unknown, scope: null as unknown }));
vi.mock("@/lib/supabase-server", () => ({ createServiceClient: () => state.db, createPublicClient: () => state.db }));
vi.mock("@/lib/team-access-server", () => ({ requireTeamScope: async () => state.scope }));

import { GET, PATCH } from "./route";

const GAMES = "00000000-0000-4000-8000-0000000000d1";
const RECORDS = "00000000-0000-4000-8000-0000000000d2";
const auth = { user: { id: "u" }, profile: { id: "111", username: "mira" }, roles: [] };
const lead = { auth, isAdmin: false, teamIds: ["t-games"] };
const admin = { auth, isAdmin: true, teamIds: null };
let tables: Record<string, Row[]>;

const patch = (body: object) => PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify(body) }));
const seen = async () => ((await (await GET()).json()).applications as Row[]).map((a) => a.id);
const row = (id: string) => tables.recruitment_applications.find((a) => a.id === id)!;

beforeEach(() => {
  tables = {
    teams: [{ id: "t-games", island: "games" }, { id: "t-records", island: "records" }, { id: "t-zeano", island: null }],
    recruitment_applications: [
      { id: GAMES, area: "games", status: "pending", reviewed_by: null },
      { id: RECORDS, area: "records", status: "pending", reviewed_by: "111" },
      { id: "none", area: null, status: "pending", reviewed_by: null },
    ],
    recruitment_roles: [], profiles: [{ id: "111", username: "mira" }], admin_audit_log: [],
  };
  state.db = fakeDb(tables);
  state.scope = lead;
});

describe("a team lead", () => {
  it("sees only their department", async () => {
    expect(await seen()).toEqual([GAMES]);
  });
  it("sees nobody when they lead a company without a department", async () => {
    state.scope = { ...lead, teamIds: ["t-zeano"] };
    expect(await seen()).toEqual([]);
    expect((await patch({ id: GAMES, status: "talk" })).status).toBe(404);
  });
  it("cannot change someone else's applicant or move one between departments", async () => {
    expect((await patch({ id: RECORDS, status: "rejected" })).status).toBe(404);
    expect(row(RECORDS).status).toBe("pending");
    expect((await patch({ id: GAMES, area: "records" })).status).toBe(403);
    expect(row(GAMES).area).toBe("games");
  });
  it("moves their own, and only a decision starts the 12 months", async () => {
    expect((await patch({ id: GAMES, status: "talk" })).status).toBe(200);
    expect(row(GAMES)).toMatchObject({ status: "talk", reviewed_by: "111", reviewed_at: null });
    await patch({ id: GAMES, status: "rejected" });
    expect(row(GAMES).reviewed_at).toEqual(expect.any(String));
  });
});

it("staff see everyone, and a note never lands in the audit log", async () => {
  state.scope = admin;
  expect(await seen()).toEqual([GAMES, RECORDS, "none"]);
  await patch({ id: GAMES, staff_note: "prywatne" });
  expect(row(GAMES).staff_note).toBe("prywatne");
  expect(JSON.stringify(tables.admin_audit_log)).not.toContain("prywatne");
});
