// add-recruitment-roles.sql on PGlite: visitors read only open roles and
// write none, applications stay closed to the browser, removing a role keeps
// its applications, and the 12-month purge still leaves undecided ones.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { STUBS } from "./test-db";

const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");
let db: PGlite;

const as = <T>(role: "anon" | "authenticated", sql: string) =>
  db.transaction(async (tx) => {
    await tx.exec(`SET LOCAL ROLE ${role}`);
    return tx.query<T>(sql);
  });

const apply = (extra: Record<string, string>) => {
  const row = { name: "Ola", email: "ola@example.com", discord: "ola", position: "Grafika", experience: "x", motivation: "y", ...extra };
  const keys = Object.keys(row);
  return db.query<{ id: string }>(
    `INSERT INTO public.recruitment_applications (${keys.join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
    Object.values(row));
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(read("add-projects.sql"));
  await db.exec(read("add-recruitment-applications.sql"));
  await db.exec(read("add-submissions.sql"));
  await apply({ type: "discord_admin" });
  await apply({ type: "dev" });
  await db.exec(read("add-recruitment-roles.sql"));
  await db.exec(read("add-recruitment-roles.sql"));
  await db.exec(`INSERT INTO public.recruitment_roles (area, title_pl, description_pl, pay, open) VALUES
    ('games', 'Grafik 3D', 'Domy do Life Flipper', 'share', true), ('games', 'Szkic', 'Jeszcze nie', 'paid', false)`);
}, 60_000);

describe("recruitment roles", () => {
  it.each(["anon", "authenticated"] as const)("%s reads only open roles and writes none", async (role) => {
    const { rows } = await as<{ title_pl: string }>(role, "SELECT title_pl FROM public.recruitment_roles");
    expect(rows.map((r) => r.title_pl)).toEqual(["Grafik 3D"]);
    await expect(as(role, "UPDATE public.recruitment_roles SET open = true")).rejects.toThrow(/permission denied/);
  });

  it("gives old Discord applications their department and leaves the catch-all for staff", async () => {
    const { rows } = await db.query<{ type: string; area: string | null }>("SELECT type, area FROM public.recruitment_applications ORDER BY type");
    expect(rows).toEqual([{ type: "dev", area: null }, { type: "discord_admin", area: "discord" }]);
  });

  it("keeps an application when its role is removed", async () => {
    const role = await db.query<{ id: string }>("SELECT id FROM public.recruitment_roles WHERE NOT open");
    const app = await apply({ role_id: role.rows[0].id, area: "games" });
    await db.exec("DELETE FROM public.recruitment_roles WHERE NOT open");
    const { rows } = await db.query("SELECT role_id, position FROM public.recruitment_applications WHERE id = $1", [app.rows[0].id]);
    expect(rows).toEqual([{ role_id: null, position: "Grafika" }]);
  });

  it("purges old decisions, never someone still in talks", async () => {
    const old = new Date(Date.now() - 400 * 86_400_000).toISOString();
    await apply({ status: "talk", name: "W rozmowie", reviewed_at: old });
    await apply({ status: "rejected", name: "Dawno", reviewed_at: old });
    await db.query("SELECT public.purge_closed_submissions()");
    const { rows } = await db.query<{ name: string }>("SELECT name FROM public.recruitment_applications WHERE name IN ('W rozmowie', 'Dawno')");
    expect(rows.map((r) => r.name)).toEqual(["W rozmowie"]);
  });
});
