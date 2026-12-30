// Every address the server answers.
import { randomBytes, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, normalize } from "node:path";
import { pipeline } from "node:stream/promises";
import type { CollectionFiles, Me, Session, UploadDone } from "../shared/api.ts";
import { KINDS, NOTES_FILE, PREVIEW_TYPES, type Kind } from "../shared/catalog.ts";
import { both, type Lang } from "../shared/lang.ts";
import { Access } from "./access.ts";
import type { Config } from "./config.ts";
import type { Db } from "./db.ts";
import { Files } from "./files.ts";
import { attachment, HttpError, json, notFound, parseRange, readCookie, readJson, readLang } from "./http.ts";
import { Library, MAX_BULK, releaseNotes, report } from "./library.ts";
import { planZip, textEntry, uniqueNames, type ZipEntry } from "./zip.ts";

const FAILED = both("Coś poszło nie tak. Spróbuj jeszcze raz.", "Something went wrong. Try again.");

type Context = { req: IncomingMessage; res: ServerResponse; url: URL; me: Me; lang: Lang; params: string[] };
type Handler = (c: Context) => unknown;

// blob: is the 3D viewer (textures inside a model) and the preview before an
// upload; wasm and the blob worker unpack Draco-compressed models.
const CSP = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "worker-src 'self' blob:", "style-src 'self'",
  "img-src 'self' blob: data: https://cdn.discordapp.com", "media-src 'self' blob:", "font-src 'self' blob:",
  "connect-src 'self' blob: data:", "manifest-src 'self'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");
const STATIC_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json", ".ico": "image/x-icon",
};

/** Only a path on this site, so a sign-in link cannot send people elsewhere. */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])[^\\\s]*$/.test(next) ? next : "/");

const idList = (raw: unknown): string[] => {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_BULK || !raw.every((id) => typeof id === "string")) {
    throw new HttpError(400, `Zaznacz od 1 do ${MAX_BULK} zasobów.`, `Select from 1 to ${MAX_BULK} assets.`);
  }
  return [...new Set(raw as string[])];
};

export function createApp(config: Config, db: Db, fetcher: typeof fetch = fetch) {
  const access = new Access(db, config, fetcher);
  const files = new Files(db, config);
  const library = new Library(db);
  const secure = config.url.startsWith("https:");
  const sessionCookie = secure ? "__Host-magazyn" : "magazyn";
  const stateCookie = secure ? "__Host-magazyn-state" : "magazyn-state";
  const cookie = (name: string, value: string, maxAge: number) =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
  const redirect = (res: ServerResponse, to: string, cookies: string[] = []) => {
    res.writeHead(302, { Location: to, "Set-Cookie": cookies, "Cache-Control": "no-store" });
    res.end();
  };

  /** Turns a finished upload into a stored file with its preview picture. */
  const takeUpload = async (body: Record<string, unknown>, me: Me) => {
    const upload = await files.store(String(body.upload ?? ""), me.id);
    const versionId = randomUUID();
    return { upload, versionId, info: body.info, thumb: await files.saveThumb(versionId, body.thumb) };
  };

  const sendList = (res: ServerResponse, from: Parameters<Library["export"]>[0]) => {
    const rows = library.export(from);
    // English whoever copies, so the file in a game's repository does not change back and forth.
    json(res, {
      files: rows.map((r) => ({ id: r.id, version: r.version_id, kind: r.kind, name: r.name, size: r.size, sha256: r.sha256 })), notes: releaseNotes(rows, "en"),
    } satisfies CollectionFiles);
  };

  const sendZip = async (res: ServerResponse, name: string, from: Parameters<Library["export"]>[0], lang: Lang) => {
    const rows = library.export(from);
    if (rows.length === 0) throw new HttpError(404, "Nie ma czego spakować.", "There is nothing to pack.");
    const names = uniqueNames(rows.map((r) => `${KINDS[r.kind as Kind].label[lang]}/${r.name}`));
    const notes = releaseNotes(rows, lang);
    const entries: ZipEntry[] = rows.map((r, i) => ({ name: names[i], path: files.blob(r.sha256), size: r.size, crc32: r.crc32, date: new Date(r.created_at) }));
    if (notes) entries.push(textEntry(NOTES_FILE[lang], `${notes}\n`));
    const zip = planZip(entries);
    res.writeHead(200, { "Content-Type": "application/zip", "Content-Length": zip.size, "Content-Disposition": attachment(`${name}.zip`), "Cache-Control": "no-store" });
    await zip.writeTo(res);
  };

  const routes: [string, RegExp, Handler][] = [
    ["GET", /^\/api\/session$/, async ({ res, me }) => json(res, {
      me, teams: await access.teams(), collections: library.collections(me),
      maxFile: config.maxFile, used: library.used(), free: await files.free(), installer: library.installer(),
    } satisfies Session)],
    ["GET", /^\/api\/suggestions$/, ({ res }) => json(res, library.suggestions())],

    ["POST", /^\/api\/uploads$/, async ({ req, res, me }) => {
      const body = await readJson(req);
      const name = String(body.name ?? "").replace(/[/\\\p{Cc}]/gu, "_").trim().slice(-200);
      if (!name) throw new HttpError(400, "Plik nie ma nazwy.", "The file has no name.");
      json(res, await files.start(me.id, name, Number(body.size)), 201);
    }],
    ["GET", /^\/api\/uploads\/([\w-]+)$/, async ({ res, me, params }) => json(res, await files.state(params[0], me.id))],
    ["PUT", /^\/api\/uploads\/([\w-]+)$/, async ({ req, res, me, params, url }) =>
      json(res, await files.append(params[0], me.id, Number(url.searchParams.get("offset")), req))],
    ["POST", /^\/api\/uploads\/([\w-]+)\/finish$/, async ({ res, me, params }) => {
      const sha256 = await files.finish(params[0], me.id);
      json(res, { sha256, duplicate: library.duplicate(sha256) } satisfies UploadDone);
    }],
    ["DELETE", /^\/api\/uploads\/([\w-]+)$/, async ({ res, me, params }) => { await files.cancel(params[0], me.id); json(res, {}); }],

    ["GET", /^\/api\/assets$/, ({ res, me, url }) => {
      const p = (name: string) => url.searchParams.get(name) ?? undefined;
      json(res, library.list({
        q: p("q"), kind: p("kind"), usage: p("usage"), team: p("team"), tag: p("tag"), author: p("author"), bpm: p("bpm"), length: p("length"), color: p("color"), collection: p("collection"),
        mine: p("mine") === "1", favorite: p("favorite") === "1", trash: p("trash") === "1", sort: p("sort"), offset: Number(p("offset")),
      }, me));
    }],
    ["POST", /^\/api\/assets$/, async ({ req, res, me }) => {
      const body = await readJson(req);
      json(res, { id: library.create(body, await takeUpload(body, me), me) }, 201);
    }],
    ["GET", /^\/api\/assets\/([\w-]+)$/, ({ res, me, params }) => json(res, library.detail(params[0], me))],
    ["POST", /^\/api\/assets\/([\w-]+)\/versions$/, async ({ req, res, me, params }) => {
      const body = await readJson(req);
      library.detail(params[0], me); // 404 before the file moves
      library.addVersion(params[0], await takeUpload(body, me), body.note, me);
      json(res, library.detail(params[0], me), 201);
    }],
    ["POST", /^\/api\/assets\/([\w-]+)\/use\/([\w-]+)$/, ({ res, me, params }) => {
      library.useVersion(params[0], params[1], me);
      json(res, library.detail(params[0], me));
    }],
    ["PUT", /^\/api\/assets\/([\w-]+)\/favorite$/, ({ res, me, params }) => { library.favorite(params[0], true, me); json(res, {}); }],
    ["DELETE", /^\/api\/assets\/([\w-]+)\/favorite$/, ({ res, me, params }) => { library.favorite(params[0], false, me); json(res, {}); }],
    ["POST", /^\/api\/edit$/, async ({ req, res, me }) => {
      const body = await readJson(req);
      const ids = idList(body.ids);
      if (body.deleted !== undefined) library.setDeleted(ids, body.deleted === true, me);
      else library.edit(ids, body, me);
      json(res, {});
    }],

    ["POST", /^\/api\/collections$/, async ({ req, res, me }) => json(res, { id: library.saveCollection(null, await readJson(req), me) }, 201)],
    ["PUT", /^\/api\/collections\/([\w-]+)$/, async ({ req, res, me, params }) => json(res, { id: library.saveCollection(params[0], await readJson(req), me) })],
    ["DELETE", /^\/api\/collections\/([\w-]+)$/, ({ res, me, params }) => { library.deleteCollection(params[0], me); json(res, {}); }],
    ["POST", /^\/api\/collections\/([\w-]+)\/items$/, async ({ req, res, params }) => {
      const body = await readJson(req);
      library.setCollected(params[0], idList(body.ids), body.inside !== false);
      json(res, {});
    }],
    ["GET", /^\/api\/collections\/([\w-]+)\/report$/, ({ res, params, lang }) => {
      library.collectionName(params[0]);
      json(res, report(library.export({ collection: params[0] }), lang));
    }],
    ["GET", /^\/api\/collections\/([\w-]+)\/files$/, ({ res, params }) => {
      library.collectionName(params[0]);
      sendList(res, { collection: params[0] });
    }],
    ["GET", /^\/api\/files$/, ({ res }) => sendList(res, "all")],
    ["GET", /^\/api\/collections\/([\w-]+)\/zip$/, ({ res, params, lang }) => sendZip(res, library.collectionName(params[0]), { collection: params[0] }, lang)],
    ["GET", /^\/api\/zip$/, ({ res, url, lang }) => sendZip(res, lang === "pl" ? "Zasoby" : "Assets", { ids: idList((url.searchParams.get("ids") ?? "").split(",").filter(Boolean)) }, lang)],

    ["GET", /^\/thumbs\/([\w-]+)$/, async ({ res, params }) => {
      const { data, type } = await files.readThumb(params[0]);
      res.writeHead(200, { "Content-Type": type, "Content-Length": data.length, "Cache-Control": "private, max-age=31536000, immutable" });
      res.end(data);
    }],
    // The name at the end is only for people and for programs that read the
    // extension from the address.
    ["GET", /^\/files\/([\w-]+)(?:\/[^/]*)?$/, async ({ req, res, params, url }) => {
      const file = library.file(params[0]);
      const type = url.searchParams.has("download") ? undefined : PREVIEW_TYPES[file.ext];
      const range = parseRange(req.headers.range, file.size);
      const headers: Record<string, string | number> = {
        "Content-Type": type ?? "application/octet-stream", "Accept-Ranges": "bytes",
        // A stored file never changes, a new version has a new address.
        "Cache-Control": "private, max-age=31536000, immutable",
        // An SVG opened in its own tab must not run scripts on this site.
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        ...(type ? {} : { "Content-Disposition": attachment(file.name) }),
      };
      if (range === "bad") {
        res.writeHead(416, { "Content-Range": `bytes */${file.size}` });
        return void res.end();
      }
      const { start, end } = range ?? { start: 0, end: file.size - 1 };
      const stream = createReadStream(files.blob(file.sha256), { start, end });
      await new Promise((opened, failed) => stream.once("open", opened).once("error", failed));
      res.writeHead(range ? 206 : 200, {
        ...headers, "Content-Length": end - start + 1, ...(range ? { "Content-Range": `bytes ${start}-${end}/${file.size}` } : {}),
      });
      await pipeline(stream, res);
    }],
  ];

  async function login(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (url.pathname === "/auth/login") {
      const next = safeNext(url.searchParams.get("next"));
      if (config.devUser) {
        return redirect(res, next, [cookie(sessionCookie, access.open({ id: "1", name: config.devUser, avatar: null, staff: true }), 86_400)]);
      }
      const state = `${randomBytes(24).toString("base64url")}.${Buffer.from(next).toString("base64url")}`;
      return redirect(res, access.loginUrl(state), [cookie(stateCookie, state, 600)]);
    }
    const state = readCookie(req, stateCookie);
    const code = url.searchParams.get("code");
    const drop = cookie(stateCookie, "", 0);
    if (!code || !state || state !== url.searchParams.get("state")) return redirect(res, "/?login=error", [drop]);
    try {
      const token = await access.signIn(code);
      if (!token) return redirect(res, "/?login=denied", [drop]);
      return redirect(res, safeNext(Buffer.from(state.split(".")[1] ?? "", "base64url").toString()), [drop, cookie(sessionCookie, token, 30 * 86_400)]);
    } catch (error) {
      console.error("[auth] sign-in failed:", error instanceof Error ? error.message : error);
      return redirect(res, "/?login=error", [drop]);
    }
  }

  async function page(res: ServerResponse, path: string): Promise<void> {
    const wanted = normalize(decodeURIComponent(path)).replace(/^[/\\]+/, "");
    let file = join(config.webDir, wanted);
    const found = !wanted.split(/[/\\]/).includes("..") && wanted !== "" && (await stat(file).catch(() => null))?.isFile();
    if (!found) {
      if (extname(wanted)) throw notFound();
      file = join(config.webDir, "index.html");
    }
    const data = await readFile(file);
    res.writeHead(200, {
      "Content-Type": STATIC_TYPES[extname(file)] ?? "application/octet-stream", "Content-Length": data.length, "Content-Security-Policy": CSP,
      "Cache-Control": /^assets[/\\]/.test(wanted) ? "public, max-age=31536000, immutable" : "no-cache",
    });
    res.end(data);
  }

  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://magazyn");
    const path = url.pathname;
    const method = req.method === "HEAD" ? "GET" : req.method ?? "GET";
    if (path === "/api/health") { db.get("SELECT 1"); return json(res, { ok: true }); }
    if (method === "GET" && (path === "/auth/login" || path === "/auth/callback")) return login(req, res, url);
    if (!/^\/(api|files|thumbs|auth)\//.test(path)) {
      if (method !== "GET") throw new HttpError(405, "Tak się nie da.", "This cannot be done.");
      return page(res, path);
    }
    // Another site can make the browser send a form here, but not this header.
    if (method !== "GET" && req.headers["x-magazyn"] !== "1") throw new HttpError(403, "Zapytanie spoza aplikacji.", "This request did not come from the app.");
    const token = readCookie(req, sessionCookie);
    if (method === "POST" && path === "/auth/logout") {
      access.close(token);
      res.setHeader("Set-Cookie", cookie(sessionCookie, "", 0));
      return json(res, {});
    }
    const me = await access.user(token);
    if (!me) throw new HttpError(401, "Zaloguj się.", "Sign in.");
    for (const [verb, pattern, handler] of routes) {
      const match = verb === method && pattern.exec(path);
      if (match) return void await handler({ req, res, url, me, lang: readLang(req), params: match.slice(1) });
    }
    throw notFound();
  }

  return {
    access, files, library,
    handle(req: IncomingMessage, res: ServerResponse): void {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "same-origin");
      if (secure) res.setHeader("Strict-Transport-Security", "max-age=31536000");
      answer(req, res).catch((error: unknown) => {
        const known = error instanceof HttpError;
        const gone = req.destroyed || res.destroyed;
        if (!known && !gone) console.error(`[http] ${req.method} ${req.url?.split("?")[0]}:`, error);
        if (res.headersSent) return void res.destroy();
        // The rest of a refused upload is not worth receiving.
        if (!req.complete) res.setHeader("Connection", "close");
        json(res, { error: (known ? error.text : FAILED)[readLang(req)] }, known ? error.status : 500);
      });
    },
  };
}
