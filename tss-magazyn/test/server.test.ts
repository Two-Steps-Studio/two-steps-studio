// The whole server over real HTTP, with Discord and the studio's database faked.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import type { AssetDetail, AssetPage, CollectionFiles, CollectionReport, Session } from "../shared/api.ts";
import { createApp } from "../server/app.ts";
import { Db } from "../server/db.ts";
import { readConfig } from "../server/config.ts";

const dir = mkdtempSync(join(tmpdir(), "magazyn-"));
const db = new Db(join(dir, "test.db"));

// Discord: the code is the person's id. Database: who is in a team.
const members = new Set(["10001", "10002"]);
const admins = new Set(["10009"]);
let databaseDown = false;
const fake = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input);
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  if (url.endsWith("/oauth2/token")) return answer({ access_token: (init!.body as URLSearchParams).get("code") });
  if (url.endsWith("/users/@me")) {
    const id = new Headers(init!.headers).get("authorization")!.slice(7);
    return answer({ id, username: `user${id}`, avatar: null });
  }
  if (databaseDown) return answer({}, 503);
  const known = [...members, ...admins, "10005"].find((id) => url.includes(id));
  if (url.includes("/profiles?")) return answer(known ? [{ id: known, settings: { isAdmin: admins.has(known) }, discord_roles: [] }] : []);
  if (url.includes("/team_members?")) return answer(known && members.has(known) ? [{ team_id: "t" }] : []);
  if (url.includes("/user_roles?")) return answer({}, 404);
  if (url.includes("/teams?")) return answer([{ slug: "games", name: "Games" }]);
  throw new Error(`unexpected ${url}`);
}) as typeof fetch;

const config = readConfig({
  DATA_DIR: dir, KEEP_FREE_GB: "0.001", MAGAZYN_URL: "http://localhost", DISCORD_CLIENT_ID: "app", DISCORD_CLIENT_SECRET: "secret",
  SUPABASE_URL: "http://database", SUPABASE_SERVICE_ROLE_KEY: "key",
});
const app = createApp(config, db, fake);
const server = createServer(app.handle);
let base = "";
before(async () => {
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => { server.closeAllConnections(); server.close(); db.raw.close(); rmSync(dir, { recursive: true }); });

async function signIn(id: string, next = "/"): Promise<{ cookie: string; location: string }> {
  const start = await fetch(`${base}/auth/login?next=${encodeURIComponent(next)}`, { redirect: "manual" });
  const state = new URL(start.headers.get("location")!).searchParams.get("state")!;
  const back = await fetch(`${base}/auth/callback?code=${id}&state=${state}`, { redirect: "manual", headers: { cookie: start.headers.getSetCookie()[0].split(";")[0] } });
  const cookie = back.headers.getSetCookie().map((c) => c.split(";")[0]).find((c) => c.startsWith("magazyn=")) ?? "";
  return { cookie, location: back.headers.get("location")! };
}
type Options = { method?: string; body?: unknown; headers?: Record<string, string> };
const call = (cookie: string, path: string, { method = "GET", body, headers }: Options = {}) =>
  fetch(base + path, { method, headers: { cookie, "x-magazyn": "1", "x-lang": "pl", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
async function ok<T>(cookie: string, path: string, options?: Options): Promise<T> {
  const res = await call(cookie, path, options);
  assert.ok(res.ok, `${options?.method ?? "GET"} ${path}: ${res.status} ${res.ok ? "" : await res.text()}`);
  return res.json() as Promise<T>;
}
async function upload(cookie: string, name: string, content: string | Uint8Array): Promise<string> {
  const data = Buffer.from(content as string);
  const { id } = await ok<{ id: string }>(cookie, "/api/uploads", { method: "POST", body: { name, size: data.length } });
  const half = Math.floor(data.length / 2);
  for (const [offset, part] of [[0, data.subarray(0, half)], [half, data.subarray(half)]] as const) {
    if (part.length) assert.equal((await fetch(`${base}/api/uploads/${id}?offset=${offset}`, { method: "PUT", headers: { cookie, "x-magazyn": "1" }, body: part })).status, 200);
  }
  return id;
}
async function add(cookie: string, name: string, content: string, fields: Record<string, unknown> = {}): Promise<string> {
  const id = await upload(cookie, name, content);
  await ok(cookie, `/api/uploads/${id}/finish`, { method: "POST" });
  return (await ok<{ id: string }>(cookie, "/api/assets", { method: "POST", body: { upload: id, title: name, kind: "sound", license: "own", ...fields } })).id;
}

test("only people from the teams get in", async () => {
  assert.equal((await call("", "/api/session")).status, 401);
  assert.deepEqual(await signIn("10005"), { cookie: "", location: "/?login=denied" });
  assert.deepEqual(await signIn("77777"), { cookie: "", location: "/?login=denied" });
  const { cookie, location } = await signIn("10001", "/?id=abc");
  assert.equal(location, "/?id=abc");
  const session = await ok<Session>(cookie, "/api/session");
  assert.equal(session.me.staff, false);
  assert.deepEqual(session.teams, [{ slug: "games", name: "Games" }]);
  assert.equal((await ok<Session>((await signIn("10009")).cookie, "/api/session")).me.staff, true);
  assert.equal((await signIn("10001", "//evil.example")).location, "/");
  assert.equal((await signIn("10001", "/\\evil.example")).location, "/");
});

test("a callback with someone else's state signs nobody in", async () => {
  const res = await fetch(`${base}/auth/callback?code=10001&state=x`, { redirect: "manual", headers: { cookie: "magazyn-state=y" } });
  assert.equal(res.headers.get("location"), "/?login=error");
  assert.ok(!res.headers.getSetCookie().some((c) => c.startsWith("magazyn=")));
});

test("someone removed from the teams loses access, an outage does not lock people out", async () => {
  members.add("10003");
  const { cookie } = await signIn("10003");
  const age = (ms: number) => db.run("UPDATE users SET checked_at = ? WHERE id = '10003'", Date.now() - ms);
  databaseDown = true;
  age(3600_000);
  assert.equal((await call(cookie, "/api/session")).status, 200);
  databaseDown = false;
  members.delete("10003");
  assert.equal((await call(cookie, "/api/session")).status, 401);
});

test("changes need the app's header", async () => {
  const { cookie } = await signIn("10001");
  assert.equal((await fetch(`${base}/api/collections`, { method: "POST", headers: { cookie }, body: '{"name":"x"}' })).status, 403);
});

test("an upload continues after a break and refuses wrong pieces", async () => {
  const { cookie } = await signIn("10001");
  const { id } = await ok<{ id: string }>(cookie, "/api/uploads", { method: "POST", body: { name: "a.wav", size: 6 } });
  const put = (offset: number, body: string, who = cookie) =>
    fetch(`${base}/api/uploads/${id}?offset=${offset}`, { method: "PUT", headers: { cookie: who, "x-magazyn": "1" }, body });
  assert.equal((await put(0, "abc")).status, 200);
  assert.equal((await put(0, "abc")).status, 409);
  assert.equal((await put(3, "d", (await signIn("10002")).cookie)).status, 404);
  assert.equal((await call(cookie, `/api/uploads/${id}/finish`, { method: "POST" })).status, 409);
  assert.equal((await put(3, "defg")).status, 413);
  const state = await ok<{ received: number }>(cookie, `/api/uploads/${id}`);
  assert.equal(state.received, 3);
  assert.equal((await put(3, "def")).status, 200);
  const done = await ok<{ sha256: string }>(cookie, `/api/uploads/${id}/finish`, { method: "POST" });
  assert.equal(done.sha256, "bef57ec7f53a6d40beb640a780a639c83bc29ac8a9816f1fc6c5c6dcd93c4721");
  assert.equal((await call(cookie, "/api/uploads", { method: "POST", body: { name: "big", size: 5 * 1024 ** 3 } })).status, 413);
});

test("search, filters and counts", async () => {
  const { cookie } = await signIn("10001");
  const turtle = await add(cookie, "ZolwKrok_01.wav", "turtle", { title: "Żółw idzie", tags: ["#Kroki", "kroki", "Zwierzęta"], author: "Łukasz", license: "cc-by", team: "games" });
  await add(cookie, "drzwi.wav", "door", { title: "Drzwi", license: "cc-by-nc" });
  await add(cookie, "motyw.ogg", "theme", { title: "Motyw główny", kind: "music" });
  const find = async (query: string) => (await ok<AssetPage>(cookie, `/api/assets?${query}`)).items.map((a) => a.title);
  for (const q of ["zolw", "ŻÓŁ", "krok 01", "lukasz", "zwierz"]) assert.deepEqual(await find(`q=${encodeURIComponent(q)}`), ["Żółw idzie"], q);
  assert.deepEqual(await find(`q=${encodeURIComponent('" OR *')}`), []);
  assert.deepEqual(await find("usage=no"), ["Drzwi"]);
  assert.deepEqual(await find("usage=credit&team=games"), ["Żółw idzie"]);
  assert.deepEqual(await find("tag=kroki"), ["Żółw idzie"]);
  const page = await ok<AssetPage>(cookie, "/api/assets?kind=music");
  assert.equal(page.total, 1);
  assert.deepEqual(page.kinds, { music: 1, sound: 2 });
  await ok(cookie, `/api/assets/${turtle}/favorite`, { method: "PUT" });
  assert.deepEqual(await find("favorite=1"), ["Żółw idzie"]);
  assert.equal((await ok<AssetPage>((await signIn("10002")).cookie, "/api/assets?favorite=1")).total, 0);
});

test("the same file is found and kept once; versions can be switched", async () => {
  const { cookie } = await signIn("10001");
  const id = await add(cookie, "v1.wav", "first");
  const again = await upload(cookie, "copy.wav", "first");
  const done = await ok<{ duplicate: { id: string } }>(cookie, `/api/uploads/${again}/finish`, { method: "POST" });
  assert.equal(done.duplicate.id, id);
  const before = (await ok<Session>(cookie, "/api/session")).used;
  await ok(cookie, "/api/assets", { method: "POST", body: { upload: again, title: "Kopia", kind: "sound", license: "own" } });
  assert.equal((await ok<Session>(cookie, "/api/session")).used, before);

  const second = await upload(cookie, "v2.wav", "second!");
  await ok(cookie, `/api/uploads/${second}/finish`, { method: "POST" });
  const thumb = Buffer.from("RIFF0000WEBPdata", "latin1").toString("base64");
  const two = await ok<AssetDetail>(cookie, `/api/assets/${id}/versions`, { method: "POST", body: { upload: second, note: "głośniej", thumb, info: { seconds: 2, peaks: [5, 900, "x"], evil: "<b>" } } });
  assert.equal(two.file.n, 2);
  assert.deepEqual(two.file.info, { seconds: 2, peaks: [5, 100, 0] });
  assert.equal((await call(cookie, `/thumbs/${two.file.id}`)).headers.get("content-type"), "image/webp");
  assert.equal(await (await call(cookie, `/files/${two.file.id}/v2.wav`)).text(), "second!");
  const old = two.versions.find((v) => v.n === 1)!;
  assert.equal((await ok<AssetDetail>(cookie, `/api/assets/${id}/use/${old.id}`, { method: "POST" })).file.n, 1);
  assert.equal((await call(cookie, `/api/assets/${id}/use/nope`, { method: "POST" })).status, 404);
});

test("files are sent in parts, need a sign-in and cannot run scripts", async () => {
  const { cookie } = await signIn("10001");
  const id = await add(cookie, 'zły "plik".svg', "<svg/>123", { kind: "image" });
  const { file } = await ok<AssetDetail>(cookie, `/api/assets/${id}`);
  assert.equal((await call("", `/files/${file.id}`)).status, 401);
  const part = await call(cookie, `/files/${file.id}`, { headers: { range: "bytes=6-" } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 6-8/9");
  assert.equal(await part.text(), "123");
  assert.equal((await call(cookie, `/files/${file.id}`, { headers: { range: "bytes=99-" } })).status, 416);
  assert.match(part.headers.get("content-security-policy")!, /sandbox/);
  const down = await call(cookie, `/files/${file.id}?download`);
  assert.equal(down.headers.get("content-type"), "application/octet-stream");
  assert.equal(down.headers.get("content-disposition"), "attachment; filename=\"z_y _plik_.svg\"; filename*=UTF-8''z%C5%82y%20%22plik%22.svg");
});

test("editing many at once, the bin and who may use it", async () => {
  const { cookie } = await signIn("10001");
  const other = (await signIn("10002")).cookie;
  const ids = [await add(cookie, "a1.wav", "a1", { tags: ["stary"] }), await add(cookie, "a2.wav", "a2")];
  await ok(other, "/api/edit", { method: "POST", body: { ids, addTags: ["nowy"], removeTags: ["stary"], author: "Ola" } });
  const one = await ok<AssetDetail>(cookie, `/api/assets/${ids[0]}`);
  assert.deepEqual([one.tags, one.author, one.title, one.history[0].action], [["nowy"], "Ola", "a1.wav", "edited"]);
  assert.equal((await call(cookie, "/api/edit", { method: "POST", body: { ids, sourceUrl: "javascript:alert(1)" } })).status, 400);
  assert.equal((await call(cookie, "/api/edit", { method: "POST", body: { ids: [ids[0], "nope"], author: "X" } })).status, 404);
  assert.equal((await ok<AssetDetail>(cookie, `/api/assets/${ids[0]}`)).author, "Ola", "all or nothing");
  assert.equal((await call(other, "/api/edit", { method: "POST", body: { ids, deleted: true } })).status, 403);
  await ok(cookie, "/api/edit", { method: "POST", body: { ids, deleted: true } });
  assert.equal((await ok<AssetPage>(cookie, "/api/assets?q=nowy")).total, 0);
  assert.equal((await ok<AssetPage>(cookie, "/api/assets?q=nowy&trash=1")).total, 2);
  await ok(other, "/api/edit", { method: "POST", body: { ids: [ids[1]], deleted: false } });
  assert.equal((await ok<AssetPage>(cookie, "/api/assets?q=nowy")).total, 1);
});

test("a collection says what blocks a release and packs into a ZIP", async () => {
  const { cookie } = await signIn("10001");
  const { id } = await ok<{ id: string }>(cookie, "/api/collections", { method: "POST", body: { name: "Life Flipper" } });
  await add(cookie, "deszcz.wav", "rain", { title: "Deszcz", license: "cc-by", author: "Ana", sourceUrl: "https://example.com/rain", collection: id });
  await add(cookie, "deszcz.wav", "rain two", { title: "Deszcz 2", license: "cc-by-nc", collection: id, ai: true });
  await add(cookie, "bęben.wav", "drum", { title: "Bęben", license: "bought", collection: id });
  const result = await ok<CollectionReport>(cookie, `/api/collections/${id}/report`);
  assert.deepEqual(result.blocked.map((b) => b.title), ["Deszcz 2"]);
  assert.deepEqual(result.missing.map((m) => [m.title, m.what]), [["Bęben", "Brakuje dowodu licencji"], ["Deszcz 2", "Brakuje linku do źródła"]]);
  assert.equal(result.ai, 1);
  assert.equal(result.credits, 'Dźwięki\n"Deszcz" - Ana (CC BY, https://creativecommons.org/licenses/by/4.0/)\n  https://example.com/rain');

  const res = await call(cookie, `/api/collections/${id}/zip`);
  const data = Buffer.from(await res.arrayBuffer());
  assert.equal(Number(res.headers.get("content-length")), data.length);
  const zip = join(dir, "out.zip");
  writeFileSync(zip, data);
  const read = "import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps({n:z.read(n).decode() for n in z.namelist()}))";
  const packed = JSON.parse(execFileSync("python3", ["-I", "-c", read, zip], { encoding: "utf8" })) as Record<string, string>;
  assert.deepEqual(Object.keys(packed).sort(), ["Autorzy i licencje.txt", "Dźwięki/bęben.wav", "Dźwięki/deszcz (2).wav", "Dźwięki/deszcz.wav"]);
  assert.equal(packed["Dźwięki/bęben.wav"], "drum");
  assert.match(packed["Autorzy i licencje.txt"], /nie do wydania:\n\nDeszcz 2/);

  assert.equal((await call((await signIn("10002")).cookie, `/api/collections/${id}`, { method: "DELETE" })).status, 403);
  await ok(cookie, `/api/collections/${id}`, { method: "DELETE" });
  assert.equal((await ok<AssetPage>(cookie, "/api/assets?q=deszcz")).total, 2);
});

test("cleaning removes only what nobody uses, and keeps a copy of the database", async () => {
  const { cookie } = await signIn("10001");
  const kept = await add(cookie, "keep.wav", "shared bytes");
  const gone = await add(cookie, "gone.wav", "shared bytes");
  const alone = await add(cookie, "alone.wav", "only here");
  const sha = async (id: string) => app.files.blob(app.library.file((await ok<AssetDetail>(cookie, `/api/assets/${id}`)).file.id).sha256);
  const [shared, single] = [await sha(kept), await sha(alone)];
  await ok(cookie, "/api/edit", { method: "POST", body: { ids: [gone, alone], deleted: true } });
  app.files.clean();
  assert.ok(existsSync(single), "still in the bin");
  db.run("UPDATE assets SET deleted_at = '2020-01-01' WHERE deleted_at IS NOT NULL");
  for (const file of [shared, single]) utimesSync(file, 1, 1);
  app.files.clean();
  assert.ok(existsSync(shared));
  assert.ok(!existsSync(single));
  assert.equal((await call(cookie, `/api/assets/${gone}`)).status, 404);
  assert.equal(readdirSync(join(dir, "backup")).length, 1);
});

test("music and pictures are found by what was measured, and people can correct it", async () => {
  const { cookie } = await signIn("10001");
  const song = await add(cookie, "song.wav", "song", { title: "Zmierzony", kind: "music", info: { seconds: 100, bpm: 128, key: "Am", evil: 1 } });
  await add(cookie, "sky.png", "sky", { title: "Niebo", kind: "image", info: { width: 10, height: 10, colors: ["blue", "white", "plaid"] } });
  const find = async (query: string) => (await ok<AssetPage>(cookie, `/api/assets?${query}`)).items.map((a) => a.title);
  assert.deepEqual(await find("bpm=110-130"), ["Zmierzony"]);
  assert.deepEqual(await find("bpm=130-"), []);
  assert.deepEqual(await find("bpm=-130&length=60-180"), ["Zmierzony"]);
  assert.deepEqual(await find("color=blue"), ["Niebo"]);
  assert.deepEqual(await find("color=red"), []);
  await ok(cookie, "/api/edit", { method: "POST", body: { ids: [song], bpm: 64, key: "" } });
  assert.deepEqual((await ok<AssetDetail>(cookie, `/api/assets/${song}`)).file.info, { seconds: 100, bpm: 64 });
  assert.equal((await call(cookie, "/api/edit", { method: "POST", body: { ids: [song], bpm: "fast" } })).status, 400);
  assert.equal((await call(cookie, "/api/edit", { method: "POST", body: { ids: [song], key: "H" } })).status, 400);
});

test("the list for copying to a computer has what is needed to compare files", async () => {
  const { cookie } = await signIn("10001");
  const { id } = await ok<{ id: string }>(cookie, "/api/collections", { method: "POST", body: { name: "Do folderu" } });
  const asset = await add(cookie, "copy me.wav", "bytes to copy", { license: "permission", author: "Ana", title: "Kopia", collection: id });
  const { files, notes } = await ok<CollectionFiles>(cookie, `/api/collections/${id}/files`);
  assert.equal(files.length, 1);
  assert.equal(files[0].id, asset);
  assert.equal(await (await call(cookie, `/files/${files[0].version}?download`)).text(), "bytes to copy");
  assert.equal(files[0].sha256, createHash("sha256").update("bytes to copy").digest("hex"));
  assert.match(notes, /^Name these in the credits:\n\nSounds\n"Kopia" - Ana \(with the author's permission\)$/);
  assert.ok((await ok<CollectionFiles>(cookie, "/api/files")).files.length > 1);
  assert.equal((await call("", "/api/files")).status, 401);
  assert.equal((await call(cookie, "/api/collections/nope/files")).status, 404);
});

test("the Windows app is offered only from an administrator", async () => {
  const name = "TSS Assets_1.1.0_x64-setup.exe";
  const member = (await signIn("10001")).cookie;
  await add(member, name, "not the real one", { kind: "other" });
  assert.equal((await ok<Session>(member, "/api/session")).installer, null);
  await add((await signIn("10009")).cookie, name, "installer", { kind: "other" });
  const { installer } = await ok<Session>(member, "/api/session");
  assert.equal(installer!.name, name);
  assert.equal(await (await call(member, `/files/${installer!.id}?download`)).text(), "installer");
});

test("answers in the person's language", async () => {
  const say = async (headers: Record<string, string>, path = "/api/session") => ((await (await fetch(base + path, { headers })).json()) as { error: string }).error;
  assert.equal(await say({ "accept-language": "pl-PL,en" }), "Zaloguj się.");
  assert.equal(await say({ "accept-language": "de" }), "Sign in.");
  assert.equal(await say({ "accept-language": "pl", "x-lang": "en" }), "Sign in.");
  assert.equal(await say({ "x-lang": "en" }, "/api/session?lang=pl"), "Zaloguj się.");
  const { cookie } = await signIn("10001");
  const { id } = await ok<{ id: string }>(cookie, "/api/collections", { method: "POST", body: { name: "Both" } });
  await add(cookie, "x.wav", "xx", { license: "cc-by", collection: id });
  assert.deepEqual((await ok<CollectionReport>(cookie, `/api/collections/${id}/report`, { headers: { "x-lang": "en" } })).missing[0].what, "Missing: the author, a link to the source");
});
