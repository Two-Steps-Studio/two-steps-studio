// add-profile-moderation.sql on PGlite, on top of the whole bundle: what a
// moderator took down stays down for the browser and for the Discord bot.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { MORE_STUBS, STUBS } from "./test-db";

const bundle = readFileSync(path.join(__dirname, "../rebuild-all.sql"), "utf8");
const USER = "00000000-0000-0000-0000-000000000001";
const DISCORD_PIC = "https://cdn.discordapp.com/avatars/111/abc123.png?size=256";
let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(MORE_STUBS);
  await db.exec(bundle);
  await db.exec(`
    INSERT INTO auth.users (id, email_confirmed_at) VALUES ('${USER}', now());
    INSERT INTO auth.identities (user_id, provider, provider_id) VALUES ('${USER}', 'discord', '111');
    INSERT INTO public.profiles (id, username, avatar_url, discord_avatar_sync) VALUES ('111', 'BadNick', '${DISCORD_PIC}', true);
    GRANT SELECT ON public.profiles TO authenticated;
    GRANT SELECT, UPDATE ON public.profiles TO service_role;`);
}, 60_000);

const row = async () => (await db.query<{ username: string; handle: string; avatar_url: string | null }>(
  "SELECT username, handle, avatar_url FROM public.profiles WHERE id = '111'")).rows[0];
const as = (role: "authenticated" | "service_role", sql: string) => db.transaction(async (tx) => {
  await tx.exec(`SET LOCAL request.jwt.claim.sub = '${USER}'; SET LOCAL ROLE ${role};`);
  await tx.exec(sql);
});
const moderate = (nick: string | null, avatar: boolean, days: number | null) => db.transaction(async (tx) => {
  await tx.exec("SET LOCAL ROLE service_role");
  return (await tx.query<{ old: unknown }>("SELECT public.moderate_profile('111', $1, $2, $3, 'nsfw', 'x') AS old", [nick, avatar, days])).rows[0].old;
});
const lockEnds = () => db.exec("UPDATE public.profiles SET nick_locked_until = now() - interval '1 day', avatar_locked_until = now() - interval '1 day'");

describe("moderate_profile", () => {
  it("replaces the nick and the address, removes the picture, tells the person why", async () => {
    expect(await moderate("user-1234", true, 7)).toEqual({ username: "BadNick", handle: "badnick", avatar_url: DISCORD_PIC });
    expect(await row()).toEqual({ username: "user-1234", handle: "user_1234", avatar_url: null });
    const { rows } = await db.query("SELECT recipient_id, kind, actor_id, data FROM public.notifications ORDER BY id");
    expect(rows).toEqual([
      { recipient_id: "111", kind: "moderation", actor_id: null, data: { action: "nick_changed", reason: "nsfw", note: "x" } },
      { recipient_id: "111", kind: "moderation", actor_id: null, data: { action: "avatar_removed", reason: "nsfw", note: "x" } },
    ]);
  });

  it("is not callable by signed-in people, and they cannot lift their own lock", async () => {
    await expect(as("authenticated", "SELECT public.moderate_profile('111', 'x', false, 0, 'nsfw')")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", "UPDATE public.profiles SET nick_locked_until = NULL")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", "UPDATE public.profiles SET username = 'x', moderated_at = now()")).rejects.toThrow(/permission denied/);
  });

  it("changes only what was asked for", async () => {
    await moderate("user-1234", false, 0);
    expect((await row()).avatar_url).toBe(DISCORD_PIC);
    await moderate(null, true, 0);
    expect((await row()).username).toBe("user-1234");
  });

  it("lets a moderator put a wrongly changed nick back", async () => {
    await moderate("user-1234", false, 0);
    await moderate("BadNick", false, 0);
    expect(await row()).toMatchObject({ username: "BadNick", handle: "badnick" });
    await as("authenticated", "UPDATE public.profiles SET username = 'Other' WHERE id = '111'");
    await as("authenticated", "UPDATE public.profiles SET username = 'badnick' WHERE id = '111'");
  });
});

describe("while locked", () => {
  it.each([7, null])("(%s days) the person gets an error for the nick and address, the rest of the profile saves", async (days) => {
    await moderate("user-1234", true, days);
    await expect(as("authenticated", "UPDATE public.profiles SET username = 'Fine' WHERE id = '111'")).rejects.toThrow(/nick_blocked/);
    await expect(as("authenticated", "UPDATE public.profiles SET handle = 'fine' WHERE id = '111'")).rejects.toThrow(/nick_blocked/);
    await as("authenticated", `INSERT INTO public.profiles (id, username, avatar_url, language) VALUES ('111', 'user-1234', '/pic.png', 'en')
      ON CONFLICT (id) DO UPDATE SET username = excluded.username, avatar_url = excluded.avatar_url, language = excluded.language`);
    expect(await row()).toMatchObject({ username: "user-1234", avatar_url: null });
    expect((await db.query("SELECT language FROM public.profiles")).rows).toEqual([{ language: "en" }]);
  });

  it("the bot keeps saving roles, without the name and picture", async () => {
    await moderate("user-1234", true, 7);
    await as("service_role", `UPDATE public.profiles SET username = 'NewDiscordName', avatar_url = 'https://cdn.discordapp.com/avatars/111/new.png', discord_roles = '{Games}' WHERE id = '111'`);
    expect(await row()).toEqual({ username: "user-1234", handle: "user_1234", avatar_url: null });
    expect((await db.query("SELECT discord_roles FROM public.profiles")).rows).toEqual([{ discord_roles: ["Games"] }]);
  });
});

describe("after the lock", () => {
  it("the old nick, address and picture stay blocked, new ones work", async () => {
    await moderate("user-1234", true, 7);
    await lockEnds();
    await expect(as("authenticated", "UPDATE public.profiles SET username = ' BADNICK ' WHERE id = '111'")).rejects.toThrow(/nick_blocked/);
    await expect(as("authenticated", "UPDATE public.profiles SET handle = 'badnick' WHERE id = '111'")).rejects.toThrow(/nick_blocked/);
    await as("service_role", "UPDATE public.profiles SET username = 'BadNick' WHERE id = '111'");
    // Same Discord picture through the site's proxy and in another size.
    await as("authenticated", "UPDATE public.profiles SET avatar_url = '/api/avatar-proxy?url=https%3A%2F%2Fcdn.discordapp.com%2Favatars%2F111%2Fabc123.webp%3Fsize%3D256' WHERE id = '111'");
    expect(await row()).toMatchObject({ username: "user-1234", avatar_url: null });
    await as("authenticated", "UPDATE public.profiles SET username = 'Nice', avatar_url = 'https://cdn.discordapp.com/avatars/111/new.png' WHERE id = '111'");
    expect(await row()).toMatchObject({ username: "Nice", avatar_url: "https://cdn.discordapp.com/avatars/111/new.png" });
  });
});
