import { beforeEach, describe, expect, it, vi } from "vitest";

// Every query fails, as when the database is down.
const failing: unknown = new Proxy(() => failing, {
  get: (_t, key) =>
    key === "then" ? (resolve: (r: unknown) => void) => resolve({ data: null, error: { message: "down" } }) : failing,
});
const client = { from: () => failing, auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } };
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/profile-id", () => ({ getProfileId: () => "111" }));
vi.mock("@/lib/auth-helpers", () => ({ requireAuth: async () => ({}), isAuthError: () => true, requireRole: () => null }));
vi.mock("@/lib/supabase-server", () => ({
  createClient: async () => client,
  createPublicClient: () => client,
  createServiceClient: () => client,
  readAsVisitor: (_key: string, read: (db: unknown) => unknown) => read(client),
}));

import { listComments, listPosts } from "./community-data";
import { listJournal, searchJournal } from "./journal-data";
import { listNotifications } from "./notifications-data";
import { searchProjects } from "./projects-data";
import { getTeamSpace, listMyTeams } from "./teams-data";

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

describe("a database outage is never shown as an empty page", () => {
  it.each([
    ["feed", () => listPosts({ kind: "all" })],
    ["followed feed", () => listPosts({ kind: "following", viewerId: "111" })],
    ["Journal", () => listJournal()],
    ["notifications", () => listNotifications()],
    ["my teams", () => listMyTeams()],
    ["one team", () => getTeamSpace("games")],
    ["project search", () => searchProjects("mosty")],
    ["Journal search", () => searchJournal("mosty")],
  ])("%s throws", async (_name, read) => {
    await expect(read()).rejects.toBeTruthy();
  });

  it("comments come back as null, so the post itself still shows", async () => {
    expect(await listComments("p1")).toBeNull();
  });
});
