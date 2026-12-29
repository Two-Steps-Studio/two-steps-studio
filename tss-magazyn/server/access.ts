// Who gets in. People sign in with Discord, and the studio's database says
// whether they are in a team (/admin/teams on the website). There is no
// second list of people to look after here.
import { createHash, randomBytes } from "node:crypto";
import type { Config } from "./config.ts";
import type { Db } from "./db.ts";
import type { Me } from "../shared/api.ts";

const SESSION_DAYS = 30;
/** Someone removed from the teams loses access within this time. */
const RECHECK_MS = 10 * 60_000;
/** While the studio's database is down, the last answer counts this long. */
const TRUST_MS = 24 * 3600_000;
const OWNER_LABELS = new Set(["owner", "owner records"]);

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
// "〔 👑︱Owner 〕//" -> "owner", as in the website's auth-helpers.ts.
const roleLabel = (role: string) => role.match(/︱\s*(.+?)\s*〕/)?.[1]?.trim().toLowerCase();

export type Membership = { member: boolean; staff: boolean };

export class Access {
  readonly #db: Db;
  readonly #config: Config;
  readonly #fetch: typeof fetch;
  readonly #checks = new Map<string, Promise<void>>();

  constructor(db: Db, config: Config, fetcher: typeof fetch) {
    this.#db = db;
    this.#config = config;
    this.#fetch = fetcher;
  }

  loginUrl(state: string): string {
    return `https://discord.com/oauth2/authorize?${new URLSearchParams({
      client_id: this.#config.discord.id, redirect_uri: `${this.#config.url}/auth/callback`,
      response_type: "code", scope: "identify", prompt: "none", state,
    })}`;
  }

  /** Discord's code -> a session token, or null when the person is in no team. */
  async signIn(code: string): Promise<string | null> {
    const token = await this.#json("https://discord.com/api/v10/oauth2/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: this.#config.discord.id, client_secret: this.#config.discord.secret,
        grant_type: "authorization_code", code, redirect_uri: `${this.#config.url}/auth/callback`,
      }),
    });
    const user = await this.#json("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${token.access_token}` } });
    const id = String(user.id ?? "");
    if (!/^\d{5,25}$/.test(id)) throw new Error("Discord nie podał identyfikatora");
    const { member, staff } = await this.membership(id);
    if (!member) return null;
    const avatar = /^\w+$/.test(user.avatar ?? "") ? `https://cdn.discordapp.com/avatars/${id}/${user.avatar}.png?size=64` : null;
    return this.open({ id, name: String(user.global_name || user.username || id).slice(0, 60), avatar, staff });
  }

  open(user: Me): string {
    const now = Date.now();
    this.#db.run(
      `INSERT INTO users (id, name, avatar, staff, checked_at, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, avatar = excluded.avatar, staff = excluded.staff, checked_at = excluded.checked_at`,
      user.id, user.name, user.avatar, Number(user.staff), now, new Date(now).toISOString());
    const token = randomBytes(32).toString("base64url");
    this.#db.run("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", hash(token), user.id, now + SESSION_DAYS * 86_400_000);
    return token;
  }

  close(token: string): void { this.#db.run("DELETE FROM sessions WHERE token = ?", hash(token)); }

  async user(token: string): Promise<Me | null> {
    if (!token) return null;
    const read = () => this.#db.get(
      "SELECT u.id, u.name, u.avatar, u.staff, u.checked_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?",
      hash(token), Date.now());
    let row = read();
    if (row && !this.#config.devUser && Date.now() - row.checked_at > RECHECK_MS) {
      await this.#recheck(row.id, row.checked_at);
      row = read();
    }
    return row ? { id: row.id, name: row.name, avatar: row.avatar, staff: row.staff === 1 } : null;
  }

  // A page asks for many things at once; they share one check.
  #recheck(id: string, checkedAt: number): Promise<void> {
    let running = this.#checks.get(id);
    if (!running) {
      running = this.membership(id).then(({ member, staff }) => {
        if (member) this.#db.run("UPDATE users SET staff = ?, checked_at = ? WHERE id = ?", Number(staff), Date.now(), id);
        else this.#db.run("DELETE FROM sessions WHERE user_id = ?", id);
      }).catch((error) => {
        console.error("[access] membership check failed:", error instanceof Error ? error.message : error);
        if (Date.now() - checkedAt > TRUST_MS) this.#db.run("DELETE FROM sessions WHERE user_id = ?", id);
      }).finally(() => this.#checks.delete(id));
      this.#checks.set(id, running);
    }
    return running;
  }

  /** Same rules as the website: team_members, or ADMIN/OWNER. */
  async membership(discordId: string): Promise<Membership> {
    const profiles = await this.#table(`profiles?or=(id.eq.${discordId},discord_id.eq.${discordId})&select=id,settings,discord_roles`);
    if (profiles.length === 0) return { member: false, staff: false };
    const labels = profiles.flatMap((p) => (Array.isArray(p.discord_roles) ? p.discord_roles : []).map(roleLabel).filter(Boolean)) as string[];
    const ids = profiles.map((p) => `"${p.id}"`).join(",");
    const [teams, grants] = await Promise.all([
      this.#table(`team_members?profile_id=in.(${encodeURIComponent(ids)})&select=team_id&limit=1`),
      // Optional on the website too: without this table there are just no extra admins.
      this.#table("user_roles?role=in.(OWNER,ADMIN)&select=user_id,discord_role_name").catch(() => []),
    ]);
    const staff = labels.some((l) => OWNER_LABELS.has(l))
      || profiles.some((p) => p.settings?.isAdmin === true)
      || grants.some((g) => g.user_id === discordId || (!!g.discord_role_name && labels.includes(g.discord_role_name)));
    return { member: staff || teams.length > 0, staff };
  }

  #teams: { at: number; list: { slug: string; name: string }[] } = { at: 0, list: [] };
  /** The studio's teams, for the "whose is it" field. Old ones are better than none. */
  async teams() {
    if (this.#config.devUser) return ["Studio", "Games", "Records", "Films", "Dev"].map((name) => ({ slug: name.toLowerCase(), name }));
    if (Date.now() - this.#teams.at > RECHECK_MS) {
      try {
        const rows = await this.#table("teams?select=slug,name&order=sort");
        this.#teams = { at: Date.now(), list: rows.map((r) => ({ slug: String(r.slug), name: String(r.name) })) };
      } catch (error) {
        console.error("[access] teams failed:", error instanceof Error ? error.message : error);
      }
    }
    return this.#teams.list;
  }

  async #table(query: string): Promise<Record<string, any>[]> {
    const { url, key } = this.#config.supabase;
    return this.#json(`${url}/rest/v1/${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  }

  async #json(url: string, init: RequestInit): Promise<any> {
    const res = await this.#fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`${new URL(url).host} odpowiedział ${res.status}`);
    return res.json();
  }
}
