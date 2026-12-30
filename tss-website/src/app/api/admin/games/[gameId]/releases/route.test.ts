// created_by points at profiles.id, which for a Discord account is the Discord
// id. Saving the auth id there stopped every upload from a Discord account.
import { beforeEach, expect, it, vi } from "vitest";
import { fakeDb, type Row } from "@/lib/fake-postgrest";

const state = vi.hoisted(() => ({ db: null as unknown, auth: null as unknown }));
vi.mock("@/lib/supabase-server", () => ({ createServiceClient: () => state.db, createClient: async () => state.db }));
vi.mock("@/lib/supabase-storage", async (original) => ({
  ...(await original<typeof import("@/lib/supabase-storage")>()),
  ensureGameBuildsBucket: async () => ({}),
}));
vi.mock("@/lib/auth-helpers", () => ({ requireAuth: async () => state.auth, isAuthError: () => false, requireAdmin: () => null }));

import { POST } from "./route";

const profile = { id: "300000000000000001", username: "mira" };
let tables: Record<string, Row[]>;

const post = () =>
  POST(
    new Request("http://x", { method: "POST", body: JSON.stringify({ version: "1.0.0", executable_path: "Gra.exe" }) }),
    { params: Promise.resolve({ gameId: "7" }) },
  );

beforeEach(() => {
  tables = { games: [{ id: 7 }], game_releases: [], profiles: [profile] };
  state.db = fakeDb(tables);
  state.auth = { user: { id: "auth-uuid" }, profile, roles: ["OWNER"] };
});

it("signs the release with the profile, not the auth account", async () => {
  expect((await post()).status).toBe(200);
  expect(tables.game_releases[0].created_by).toBe(profile.id);
});

it("still takes the release when the profile could not be read", async () => {
  state.auth = { user: { id: "auth-uuid" }, roles: ["OWNER"] };
  expect((await post()).status).toBe(200);
  expect(tables.game_releases[0].created_by).toBeNull();
});

it("keeps the database's own words out of the answer", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  state.db = fakeDb(tables, "POST game_releases");
  const res = await post();
  expect(res.status).toBe(500);
  expect((await res.json()).error).toMatch(/^Baza danych nie/);
});
