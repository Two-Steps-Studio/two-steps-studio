// Stand-in for Supabase (PostgREST + the bits of GoTrue the site calls) for
// the Playwright tests: fixed fixture rows, eq/in/or filters, offset/limit
// capped at 1000 like Supabase, and a signed ES256 session so pages that
// need a logged-in user render. Not a database: writes are not stored.
// Run: node e2e/mock-supabase.mjs (port 54329). GET /__e2e/cookie returns
// the auth cookie (name=value) for a logged-in "kenic" (admin).
import crypto from "node:crypto";
import http from "node:http";
// GitHub releases of the audio plugins (GITHUB_API_URL, PLUGINS_REPO in playwright.config.ts).
const pluginRelease = (tag_name, name, id, file, body) => ({
  tag_name, name, draft: false, prerelease: false, published_at: "2026-12-23T16:30:00Z", body,
  assets: [
    { id, name: `${file}-win64-setup.exe`, size: 7584378, download_count: 12, digest: `sha256:${"a".repeat(64)}` },
    { id: id + 1, name: `${file}-win64.zip`, size: 7333055, download_count: 4, digest: `sha256:${"b".repeat(64)}` },
  ],
});
const pluginReleases = [
  pluginRelease("voiceshift-v1.1.0", "VoiceShift", 201, "VoiceShift-1.1.0", "- New window\n- Smoother pitch changes"),
  pluginRelease("cineview-v1.3.0", "CineView", 101, "CineView-1.3.0", "- Laptop and earbuds\n- Standalone app"),
];
const news = [
  { id: 3, slug: 'devlog-1-mosty-z-lin-3', kind: 'devlog', project_id: 'p1', title: 'Devlog #1: mosty z lin', title_en: 'Devlog #1: rope bridges', content: 'W tym tygodniu zbudowaliśmy pierwszy prototyp mostów. Liny się bujają, duszki po nich chodzą, a czasem spadają.\n\nNastępny krok: fizyka wiatru między wyspami.', content_en: null, image_url: null, author: 'kenic', published_at: '2026-12-06T10:00:00Z' },
  { id: 2, slug: 'nowa-strona-tss-2', kind: 'announcement', project_id: null, title: 'Budujemy nową stronę TSS', title_en: 'We are building the new TSS site', content: 'Strona przechodzi na świat The Colorful Universe: wyspy, duszki i projekty w jednym miejscu.', content_en: 'The site is moving to The Colorful Universe: islands, sprites and projects in one place.', image_url: null, author: null, published_at: '2026-12-05T10:00:00Z' },
  { id: 1, slug: 'pixel-courier-1-2-1', kind: 'news', project_id: "00000000-0000-4000-8000-000000000002", title: 'Pixel Courier 1.2 już jest', title_en: null, content: 'Nowe poziomy i poprawki sterowania.', content_en: null, image_url: null, author: null, published_at: '2026-11-20T10:00:00Z' },
];
const projects = [
  { id: "p9", slug: "lofi-wyspy", island: "records", status: "released", relation: "original", visibility: "public", title_pl: "Lofi Wyspy", title_en: "Lofi Isles", summary_pl: "Muzyka i podcast z wysp.", summary_en: "Music and a podcast from the isles.", body_pl: "Utwory i rozmowy.", body_en: null, cover_url: null, featured: false, updated_at: "2026-12-01T10:00:00Z" },
  { id: "00000000-0000-4000-8000-000000000001", slug: "skyward-isles", island: "games", status: "development", relation: "original", visibility: "public",
    title_pl: "Skyward Isles", title_en: "Skyward Isles", summary_pl: "Kooperacyjna gra o budowaniu mostów między latającymi wyspami.", summary_en: "A co-op game about building bridges between floating islands.",
    body_pl: "Budujecie mosty, zbieracie duszki i ratujecie miasto, zanim wyspy odpłyną.\n\nObecnie: prototyp mechaniki lin i pierwsza wyspa.", body_en: null, cover_url: null, featured: true, updated_at: "2026-12-07T10:00:00Z" },
  { id: "00000000-0000-4000-8000-000000000002", slug: "pixel-courier", island: "games", status: "released", relation: "original", visibility: "public",
    title_pl: "Pixel Courier", title_en: null, summary_pl: "Zręcznościówka o kurierze w mieście z pikseli. Do pobrania w aplikacji TSS.", summary_en: null,
    body_pl: "Krótka gra arcade.", body_en: null, cover_url: null, featured: false, updated_at: "2026-11-20T10:00:00Z" },
  { id: "p3", slug: "noc-w-lesie", island: "games", status: "concept", relation: "community", visibility: "public",
    created_by: "222", title_pl: "Noc w lesie", title_en: "A Night in the Woods", summary_pl: "Pomysł społeczności na krótki horror narracyjny.", summary_en: "A community idea for a short narrative horror.",
    body_pl: null, body_en: null, cover_url: null, featured: false, updated_at: "2026-11-02T10:00:00Z" },
  // A studio page whose game is gone: only /admin/pages can fix or delete it.
  { id: "00000000-0000-4000-8000-000000000010", slug: "stary-prototyp-10", island: "games", status: "development", relation: "original", visibility: "unlisted",
    title_pl: "Stary prototyp", title_en: null, summary_pl: "Gra idke", summary_en: null, body_pl: null, body_en: null, cover_url: null, featured: false, updated_at: "2026-10-02T10:00:00Z" },
];
const games = [{ id: 7, project_id: "00000000-0000-4000-8000-000000000002", visibility: "public", status: "published", title: "Pixel Courier", version: "1.2.0", developer: "Two Steps Studio", release_date: "2026-10-01",
  steam_url: null, itch_url: "https://example.itch.io/pixel-courier", epic_url: null, changelog: "1.2.0 - nowe poziomy\n1.1.0 - poprawki sterowania",
  game_screenshots: [], game_requirements: [{ id: 1, requirement_type: "minimum", os: "Windows 10", processor: "2 GHz", memory: "4 GB", graphics: "Intel HD 620", storage: "500 MB" }] }];
const beatPackages = [["free", 0], ["basic", 29.99], ["premium", 59.99]].map(([tier, price]) => ({ tier, price: String(price) }));
const beats = [
  { id: "b1", title: "Night Drive", description: "Mroczny beat w stylu trap", bpm: 140, key: "Cm", status: "available", upload_date: "2026-04-05", preview_url: "https://cdn.example.com/night-drive.mp3", packages: beatPackages },
  { id: "b2", title: "Summer Vibes", description: "Letni beat popowy", bpm: 120, key: "Gm", status: "available", upload_date: "2026-04-05", packages: beatPackages },
];
const members = [{ project_id: "00000000-0000-4000-8000-000000000001", profile_id: "111", role: "owner", status: "active" }, { project_id: "00000000-0000-4000-8000-000000000001", profile_id: "222", role: "editor", status: "active" }, { project_id: "p3", profile_id: "222", role: "owner", status: "active" }];
projects[1].github_repo = "Two-Steps-Studio/two-steps-studio";
const profiles = [
  { id: "111", handle: "kenic", username: "kenic", avatar_url: null, xp: 5200, equipped_frame: "frame-gold", equipped_nick_color: null, background: null, discord_roles: [], total_messages: 12840, total_voice_minutes: 3410, joined_at: "2024-03-02T10:00:00Z", profile_island: "games", show_projects: true, show_achievements: true, show_stats: true, notifications_muted: ["follow"], discord_avatar_sync: false },
  { id: "222", handle: "mira", username: "mira", avatar_url: null, xp: 300, equipped_frame: null, equipped_nick_color: null, background: null, discord_roles: [], total_messages: 120, total_voice_minutes: 40, joined_at: "2025-06-01T10:00:00Z", profile_island: "records", show_projects: true, show_achievements: false, show_stats: true },
];
const teams = [
  { id: "00000000-0000-4000-8000-0000000000a1", slug: "games", kind: "department", name: "Games", description: "Gry studia: od prototypu do wydania.", island: "games", discord_url: "https://discord.com/channels/1/2", guidon_url: "http://127.0.0.1:54330/projects/00000000-0000-4000-8000-00000000b0a1", sort: 20 },
  { id: "00000000-0000-4000-8000-0000000000a2", slug: "zeano", kind: "company", name: "ZEANO", description: null, island: null, discord_url: null, guidon_url: null, sort: 70 },
  { id: "00000000-0000-4000-8000-0000000000a3", slug: "films", kind: "department", name: "Films", description: null, island: "films", discord_url: null, guidon_url: null, sort: 40 },
];
const team_members = [{ team_id: teams[0].id, profile_id: "111", role: "lead" }, { team_id: teams[0].id, profile_id: "222", role: "member" }, { team_id: teams[1].id, profile_id: "111", role: "member" }];
// /admin/members: kenic leads Games but lacks @Games Lead on Discord (shown as a mismatch).
const role_mappings = [
  { discord_role_id: "900000000000000001", team_id: teams[0].id, team_role: "member", global_role: null },
  { discord_role_id: "900000000000000002", team_id: teams[0].id, team_role: "lead", global_role: null },
  { discord_role_id: "900000000000000003", team_id: null, team_role: null, global_role: "MODERATOR" },
];
const guild_roles = [
  { id: "900000000000000001", name: "Games", position: 5 }, { id: "900000000000000002", name: "Games Lead", position: 6 },
  { id: "900000000000000003", name: "Moderator", position: 8 }, { id: "900000000000000004", name: "Records", position: 4 },
];
const user_roles = [{ user_id: "222", role: "MODERATOR" }];
const MEMBER_DISCORD_ROLES = { "111": ["〔 👑︱Owner 〕", "Games"], "222": ["Games", "Moderator"] };
const hoursFromNow = (h) => new Date(Math.round((Date.now() + h * 3600000) / 1800000) * 1800000).toISOString();
const team_meetings = [
  { id: "m1", team_id: teams[0].id, title: "Planowanie sprintu", agenda: "Co wchodzi do wersji 0.4\nKto robi menu", starts_at: hoursFromNow(20), duration_min: 60, created_by: "111" },
  { id: "m2", team_id: teams[0].id, title: "Playtest Skyward Isles", agenda: null, starts_at: hoursFromNow(70), duration_min: 90, created_by: "222" },
  { id: "m3", team_id: teams[0].id, title: "Przegląd tygodnia", agenda: null, starts_at: hoursFromNow(-50), duration_min: 30, created_by: "111" },
];
const achievements = [
  { id: 1, name: "Gaduła", description: "1000 wiadomości", icon: null, image_url: null, rarity: "rare", requirement_type: "messages", requirement_value: 1000 },
  { id: 2, name: "Głos ludu", description: "1000 minut na głosowym", icon: null, image_url: null, rarity: "epic", requirement_type: "voice_minutes", requirement_value: 1000 },
  { id: 3, name: "Legenda", description: "Poziom 20", icon: null, image_url: null, rarity: "legendary", requirement_type: "level", requirement_value: 20 },
];
const posts = [
  { id: "a0000000-0000-4000-8000-000000000001", author_id: "222", project_id: null, body: "Ktoś gra dziś wieczorem w Pixel Courier? Mam nowy rekord na 3. poziomie i chcę go komuś pokazać 😄", image_url: null, created_at: "2026-12-08T10:40:00Z", edited_at: null, hidden_at: null },
  { id: "a0000000-0000-4000-8000-000000000002", author_id: "111", project_id: "00000000-0000-4000-8000-000000000001", body: "Mosty z lin działają! Duszki już po nich chodzą, a wiatr między wyspami lekko je buja.\n\nW przyszłym tygodniu pierwsza grywalna wyspa.", image_url: null, created_at: "2026-12-08T09:15:00Z", edited_at: "2026-12-08T09:20:00Z", hidden_at: null },
  { id: "a0000000-0000-4000-8000-000000000003", author_id: "222", project_id: "p3", body: "Szukam kogoś do dźwięków do \"Nocy w lesie\": szum drzew, kroki, trzask gałęzi. Odezwijcie się na Discordzie.", image_url: null, created_at: "2026-12-07T18:02:00Z", edited_at: null, hidden_at: null },
];
const post_reactions = [
  { post_id: posts[1].id, profile_id: "222", kind: "fire" }, { post_id: posts[1].id, profile_id: "333", kind: "fire" },
  { post_id: posts[1].id, profile_id: "444", kind: "heart" }, { post_id: posts[0].id, profile_id: "111", kind: "laugh" },
];
const post_comments = [
  { id: "c0000000-0000-4000-8000-000000000001", post_id: posts[1].id, author_id: "222", body: "Wygląda świetnie, chętnie przetestuję!", created_at: "2026-12-08T09:30:00Z", hidden_at: null },
  { id: "c0000000-0000-4000-8000-000000000002", post_id: posts[1].id, author_id: "111", body: "Dzięki! Wrzucę build na Discorda w piątek.", created_at: "2026-12-08T09:42:00Z", hidden_at: null },
];
const notifications = [
  { id: 5, recipient_id: "111", kind: "comment", actor_id: "222", post_id: posts[1].id, project_id: null, data: { excerpt: "Wygląda świetnie, chętnie przetestuję!" }, read_at: null, created_at: "2026-12-08T09:30:00Z" },
  { id: 4, recipient_id: "111", kind: "reaction", actor_id: "222", post_id: posts[1].id, project_id: null, data: { reaction: "fire" }, read_at: null, created_at: "2026-12-08T09:20:00Z" },
  { id: 3, recipient_id: "111", kind: "follow", actor_id: "222", post_id: null, project_id: null, data: {}, read_at: "2026-12-08T08:00:00Z", created_at: "2026-12-07T20:00:00Z" },
  { id: 2, recipient_id: "111", kind: "invite", actor_id: "222", post_id: null, project_id: "p3", data: { role: "editor" }, read_at: "2026-12-08T08:00:00Z", created_at: "2026-12-07T18:00:00Z" },
  { id: 1, recipient_id: "111", kind: "project_post", actor_id: "222", post_id: posts[2].id, project_id: "p3", data: { excerpt: "Szukam kogoś do dźwięków do Nocy w lesie" }, read_at: "2026-12-08T08:00:00Z", created_at: "2026-12-07T18:02:00Z" },
];
const follows = [{ id: 1, follower_id: "222", profile_id: "111", project_id: null }, { id: 2, follower_id: "111", profile_id: null, project_id: "00000000-0000-4000-8000-000000000002" }];
const recruitment_roles = [
  { id: "00000000-0000-4000-8000-0000000000c1", area: "games", title_pl: "Grafik 3D", title_en: "3D artist", project: "Life Flipper", pay: "share", open: true,
    description_pl: "Domy, meble i narzędzia do gry o remontowaniu mieszkań. Wystarczy Blender i chęć nauki low-poly.", description_en: "Houses, furniture and tools for a game about renovating flats. Blender and an interest in low-poly is enough." },
  { id: "00000000-0000-4000-8000-0000000000c2", area: "records", title_pl: "Kompozytor", title_en: null, project: null, pay: "volunteer", open: true,
    description_pl: "Spokojne utwory do gier i filmów studia.", description_en: null },
  { id: "00000000-0000-4000-8000-0000000000c3", area: "dev", title_pl: "Programista Unity", title_en: null, project: "Life Flipper", pay: "share", open: false,
    description_pl: "Mechaniki remontu i ekonomia gry.", description_en: null },
];
const application = (n, fields) => ({ id: `00000000-0000-4000-8000-0000000000d${n}`, source: "recruitment", type: "dev", role_id: null, profile_id: null, locale: "pl", staff_note: null, portfolio: null, reviewed_by: null, reviewed_at: null, ...fields });
const recruitment_applications = [
  application(1, { name: "Ola", email: "ola@example.com", discord: "ola.blend", area: "games", position: "Grafik 3D", status: "pending", portfolio: "https://example.com/ola", profile_id: "222", experience: "Dwa lata Blendera, kilka małych scen low-poly i jedna gra na game jam.", motivation: "Lubię gry o budowaniu i chcę zobaczyć swoje modele w prawdziwej grze.", created_at: "2026-12-28T18:20:00Z" }),
  application(2, { name: "Bartek", email: "bartek@example.com", discord: "bartek_dev", area: null, position: "Programista", status: "pending", experience: "Unity i C#, dwa prototypy.", motivation: "Szukam zespołu do większego projektu.", created_at: "2026-12-27T09:05:00Z" }),
  application(3, { name: "Maja", email: "maja@example.com", discord: "majowa", area: "records", position: "Kompozytor", status: "talk", staff_note: "Rozmowa w piątek o 18 na kanale Records.", reviewed_by: "111", experience: "Szkoła muzyczna, FL Studio.", motivation: "Muzyka do gier.", created_at: "2026-12-20T12:00:00Z" }),
];
const USER_ID = "00000000-0000-0000-0000-00000000000a";
const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const JWKS = JSON.stringify({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "e2e", alg: "ES256", use: "sig" }] });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function session() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: "ES256", typ: "JWT", kid: "e2e" }) + "." + b64({ sub: USER_ID, exp: now + 3600, iat: now, role: "authenticated", aud: "authenticated" });
  const sig = crypto.sign("sha256", Buffer.from(head), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return { access_token: `${head}.${sig}`, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: "r",
    user: { id: USER_ID, aud: "authenticated", role: "authenticated", email: "kenic@example.com", app_metadata: { provider: "discord" }, user_metadata: { provider_id: "111", full_name: "kenic" }, identities: [{ id: "111", identity_id: "i1", user_id: USER_ID, provider: "discord", identity_data: {} }] } };
}
function filter(rows, q) {
  for (const [k, v] of q) {
    if (["select", "order", "limit", "offset"].includes(k)) continue;
    if (k === "or") {
      const conds = v.replace(/^\(|\)$/g, "").split(/,(?![^(]*\))/).map((c) => { const [col, op, ...rest] = c.split("."); return { col, op, val: rest.join(".").replace(/[%*]/g, "") }; });
      const like = (r, c) => String(r[c.col] ?? "").startsWith(c.val);
      const inSet = (r, c) => c.val.replace(/[()]/g, "").split(",").includes(String(r[c.col]));
      rows = rows.filter((r) => conds.some((c) => (c.op === "ilike" && String(r[c.col] ?? "").toLowerCase().includes(c.val.toLowerCase())) || (c.op === "eq" && String(r[c.col]) === c.val) || (c.op === "like" && like(r, c)) || (c.op === "in" && inSet(r, c))));
      continue;
    }
    const [op, val] = [v.split(".")[0], v.split(".").slice(1).join(".")];
    if (op === "eq") rows = rows.filter((r) => String(r[k]) === val);
    if (op === "is" && val === "null") rows = rows.filter((r) => r[k] == null);
    if (op === "gte") rows = rows.filter((r) => String(r[k]) >= val);
    if (op === "gt") rows = rows.filter((r) => String(r[k]) > val);
    if (op === "is") rows = rows.filter((r) => String(r[k] ?? null) === val);
    if (op === "in") { const set = val.replace(/[()]/g, "").split(","); rows = rows.filter((r) => set.includes(String(r[k]))); }
  }
  return rows;
}
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  res.setHeader("access-control-allow-origin", req.headers.origin || "*"); res.setHeader("access-control-allow-headers", "*"); res.setHeader("access-control-allow-methods", "*"); res.setHeader("access-control-allow-credentials", "true"); res.setHeader("access-control-expose-headers", "x-supabase-api-version");
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  if (u.pathname === "/auth/v1/.well-known/jwks.json") { res.setHeader("content-type", "application/json"); return res.end(JWKS); }
  if (u.pathname === "/repos/tss/plugins/releases") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(pluginReleases)); }
  if (u.pathname === "/auth/v1/token") {
    let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
      res.setHeader("content-type", "application/json"); res.setHeader("x-supabase-api-version", "2024-01-01");
      if (JSON.parse(raw || "{}").password === "goodpass") return res.end(JSON.stringify(session()));
      res.statusCode = 400; res.end(JSON.stringify({ code: "invalid_credentials", message: "Invalid login credentials" }));
    });
    return;
  }
  if (u.pathname === "/__e2e/cookie") return res.end(`sb-127-auth-token=base64-${Buffer.from(JSON.stringify(session())).toString("base64url")}`);
  if (u.pathname === "/auth/v1/user") {
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify({ id: USER_ID, aud: "authenticated", role: "authenticated", email: "kenic@example.com",
      app_metadata: { provider: "discord" }, user_metadata: { provider_id: "111", full_name: "kenic" }, identities: [{ id: "111", identity_id: "i1", user_id: USER_ID, provider: "discord", identity_data: {} }],
      created_at: "2024-01-01T00:00:00Z" }));
  }
  if (u.pathname === "/rest/v1/rpc/redeem_promo_code") {
    let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
      const code = JSON.parse(raw || "{}").p_code;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(code === "GOOD"
        ? [{ success: true, message: "Kod odebrany!", reward_money: 500, reward_xp: 20, new_money: 1500 }]
        : [{ success: false, message: code === "OLD" ? "Ten kod już wygasł." : "Nieprawidłowy kod.", reward_money: 0, reward_xp: 0, new_money: 0 }]));
    });
    return;
  }
  const table = u.pathname.replace("/rest/v1/", "");
  const now = Date.now();
  const ago = (min) => new Date(now - min * 60000).toISOString();
  const studio_status = [
    { key: "site", ok: true, detail: "84 ms", since: ago(3 * 24 * 60), checked_at: ago(2) },
    { key: "database", ok: true, detail: "41 ms", since: ago(26 * 60), checked_at: ago(2) },
    { key: "zeano", ok: false, detail: "HTTP 502", since: ago(18), checked_at: ago(2) },
  ];
  const day = (d, h) => { const t = new Date(now + d * 86400000); t.setHours(h, 0, 0, 0); return t.toISOString(); };
  const e_sport_events = [
    { id: 3, name: "Turniej Duszków 2v2", description: "Drabinka do dwóch przegranych, nagroda 50 000 monet.", event_date: day(6, 19), max_participants: 16 },
    { id: 4, name: "Playtest Skyward Isles 0.4", description: null, event_date: day(9, 18), max_participants: null },
  ];
  const event_participants = [
    { event_id: 3, user_id: "111", username: "kenic" }, { event_id: 3, user_id: "222", username: "ola" }, { event_id: 3, user_id: "333", username: "bartek" },
  ];
  const economy_adjustments = [
    { id: 12, user_id: "222", field: "money", delta: 5000, before_value: "1200", after_value: "6200", reason: "Nagroda za turniej", actor_id: "111", reverts: null, created_at: ago(40) },
    { id: 11, user_id: "222", field: "vip_status", delta: null, before_value: "false", after_value: "true", reason: "Wsparcie na Patronite", actor_id: "111", reverts: null, created_at: ago(26 * 60) },
    { id: 10, user_id: "333", field: "money", delta: -800, before_value: "900", after_value: "100", reason: "Zwrot za błąd w sklepie", actor_id: "111", reverts: null, created_at: ago(3 * 24 * 60) },
    { id: 9, user_id: "333", field: "money", delta: 800, before_value: "100", after_value: "900", reason: "Cofnięcie #8", actor_id: "111", reverts: 8, created_at: ago(4 * 24 * 60) },
  ];
  const discord_online_history = Array.from({ length: 1440 }, (_, i) => ({ online_count: i % 50, recorded_at: new Date(now - (1439 - i) * 60000).toISOString() }));
  const data = { recruitment_roles, recruitment_applications, discord_online_history, beats, projects, games, project_members: members, music_tracks: [{ id: 1, title: "Mosty", artist: "TSS", album: "Wyspy", genre: "other", description: "Opis", lyrics: null, cover_image_url: null, audio_url: null, duration_seconds: 125, release_date: "2026-05-03", plays: 42, tags: ["lofi"], visibility: "public", external_links: null, project_id: "p9" }], podcast_series: [{ id: 5, title: "Rozmowy z wysp", description: "Seria", cover_image_url: null, visibility: "public", project_id: "p9" }], podcasts: [{ id: 7, series_id: 5, title: "Odcinek 1: mosty", description: "Jak powstały mosty.", visibility: "public", published_date: "2026-11-02", duration_seconds: 1800, thumbnail_url: null, audio_file_url: null, episode_number: 1, season: 1 }], public_profiles: profiles, profiles: profiles.map((p) => ({ ...p, discord_roles: MEMBER_DISCORD_ROLES[p.id] ?? [], level: p.id === "111" ? 24 : 6, pln_balance: p.id === "111" ? 12.5 : 0, money: p.id === "222" ? 6200 : 900, bank: 15000, vip_status: p.id === "222", settings: p.id === "111" ? { isAdmin: true } : {} })), newsletter_subs: [{ email: "a@b.pl" }, { email: "c@d.pl" }], news, achievements, posts, post_reactions, post_comments, follows, notifications, teams, team_members, team_meetings, role_mappings, guild_roles, user_roles, studio_status, economy_adjustments, game_reports: [{ id: "00000000-0000-4000-8000-0000000000a1", project_id: "00000000-0000-4000-8000-000000000001", kind: "bug", body: "Most znika po skoku z drugiej wyspy, postać spada w chmury.", version: "0.4.1", platform: "pc", screenshot_url: null, source: "web", status: "new", reporter_id: "222", created_at: ago(90) }, { id: "00000000-0000-4000-8000-0000000000a2", project_id: "00000000-0000-4000-8000-000000000001", kind: "feedback", body: "Muzyka na trzeciej wyspie jest za głośna względem efektów.", version: "0.4.1", platform: "linux", screenshot_url: null, source: "discord", status: "new", reporter_id: "333", created_at: ago(30 * 60) }, { id: "00000000-0000-4000-8000-0000000000a3", project_id: "00000000-0000-4000-8000-000000000001", kind: "bug", body: "Gra zawiesza się przy zapisie, gdy dysk jest pełny.", version: "0.3.9", platform: "pc", screenshot_url: null, source: "web", status: "confirmed", reporter_id: "222", created_at: ago(3 * 24 * 60) }], tickets: [{ id: 1, status: "open" }], admin_audit_log: [{ id: 3, actor_id: "111", action: "economy.adjust", target: "222", detail: { reason: "Nagroda za turniej" }, created_at: ago(20) }, { id: 2, actor_id: "111", action: "team.member.set", target: "222", detail: {}, created_at: ago(3 * 60) }, { id: 1, actor_id: "111", action: "bot.settings", target: null, detail: { LEVEL_UP_CHANNEL: [null, "123"] }, created_at: ago(26 * 60) }], e_sport_events, event_participants, mod_warnings: [{ user_id: "222" }] }[table];
  let rows = data ? filter(data, u.searchParams) : [];
  res.setHeader("content-range", `*/${rows.length}`); // count: "exact" reads the total from here
  // PostgREST paging: offset/limit, capped at max_rows = 1000 like Supabase.
  const off = Number(u.searchParams.get("offset") || 0), lim = Math.min(Number(u.searchParams.get("limit") || 1000), 1000);
  rows = rows.slice(off, off + lim);
  const one = (req.headers.accept || "").includes("pgrst.object");
  res.setHeader("content-type", "application/json");
  if (!data) { res.statusCode = 200; return res.end(one ? "null" : "[]"); }
  if (one) { if (!rows.length) { res.statusCode = 406; return res.end(JSON.stringify({ code: "PGRST116", message: "0 rows" })); } return res.end(JSON.stringify(rows[0])); }
  res.end(JSON.stringify(rows));
}).listen(54329, () => console.log("mock up"));
