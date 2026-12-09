// add-cosmetics-ownership.sql on PGlite: a signed-in user can only wear
// cosmetics from their own inventory; the service role is not limited.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(`
    ALTER TABLE public.profiles ADD COLUMN equipped_frame text, ADD COLUMN equipped_nick_color text,
      ADD COLUMN background text DEFAULT 'Two Steps Studio', ADD COLUMN username text;
    CREATE TABLE public.shop_items (id text PRIMARY KEY, category text, value text);
    CREATE TABLE public.user_inventory (user_id text, item_id text);
    INSERT INTO public.shop_items VALUES ('frame-gold','frame','x'), ('nick-red','nick_color','#f00'),
      ('bg-blue','background','Blue'), ('bg-red','background','Red');
    INSERT INTO public.profiles (id, background) VALUES ('111', 'Panther'), ('222', 'Two Steps Studio');
    INSERT INTO public.user_inventory VALUES ('111','frame-gold'), ('111','bg-blue');
    GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
    GRANT SELECT ON public.shop_items, public.user_inventory TO authenticated;`);
  await db.exec(read("add-cosmetics-ownership.sql"));
  await db.exec(read("add-cosmetics-ownership.sql"));
}, 60_000);

const asUser = (sql: string) => db.exec(`SET ROLE authenticated; ${sql}; RESET ROLE;`).finally(() => db.exec("RESET ROLE"));

describe("owned cosmetics", () => {
  it("lets a user wear what they own", async () => {
    await asUser("UPDATE public.profiles SET equipped_frame = 'frame-gold', background = 'Blue' WHERE id = '111'");
    await asUser("UPDATE public.profiles SET background = 'Two Steps Studio', equipped_frame = NULL WHERE id = '111'");
  });

  it("refuses items they don't own", async () => {
    await expect(asUser("UPDATE public.profiles SET equipped_nick_color = 'nick-red' WHERE id = '111'")).rejects.toThrow(/cosmetic_not_owned/);
    await expect(asUser("UPDATE public.profiles SET background = 'Red' WHERE id = '111'")).rejects.toThrow(/cosmetic_not_owned/);
    await expect(asUser("UPDATE public.profiles SET equipped_frame = 'frame-gold' WHERE id = '222'")).rejects.toThrow(/cosmetic_not_owned/);
  });

  it("refuses an item id from another category", async () => {
    await expect(asUser("UPDATE public.profiles SET equipped_nick_color = 'frame-gold' WHERE id = '111'")).rejects.toThrow(/cosmetic_not_owned/);
  });

  it("keeps an already-worn background when other fields change", async () => {
    await db.exec("UPDATE public.profiles SET background = 'Panther' WHERE id = '222'");
    await asUser("UPDATE public.profiles SET username = 'x', background = 'Panther' WHERE id = '222'");
  });

  it("lets the profile form's upsert save while wearing a legacy background", async () => {
    await asUser("INSERT INTO public.profiles (id, username, background, equipped_frame) VALUES ('222', 'y', 'Panther', NULL) ON CONFLICT (id) DO UPDATE SET username = EXCLUDED.username, background = EXCLUDED.background, equipped_frame = EXCLUDED.equipped_frame");
    await expect(asUser("INSERT INTO public.profiles (id, background) VALUES ('222', 'Red') ON CONFLICT (id) DO UPDATE SET background = EXCLUDED.background")).rejects.toThrow(/cosmetic_not_owned/);
  });

  it("checks frames on a brand-new profile row", async () => {
    await expect(asUser("INSERT INTO public.profiles (id, equipped_frame) VALUES ('333', 'frame-gold')")).rejects.toThrow(/cosmetic_not_owned/);
    await asUser("INSERT INTO public.profiles (id, username) VALUES ('333', 'z')");
  });

  it("does not limit the service role", async () => {
    await db.exec("SET ROLE service_role; UPDATE public.profiles SET equipped_nick_color = 'nick-red' WHERE id = '222'; RESET ROLE;");
  });
});
