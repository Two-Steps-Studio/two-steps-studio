// Assets, versions and collections: every read and write of the library.
import { randomUUID } from "node:crypto";
import type { SQLInputValue } from "node:sqlite";
import type { AssetCard, AssetDetail, AssetPage, Collection, CollectionReport, FileInfo, Me, Session } from "../shared/api.ts";
import { cleanTags, COLOR_IDS, extensionOf, KEYS, MAX_BPM, KIND_IDS, KINDS, LICENSE_IDS, LICENSES, licensesFor, plain, type Kind, type License, type Usage } from "../shared/catalog.ts";
import { both, type Lang } from "../shared/lang.ts";
import type { Db, Row } from "./db.ts";
import { HttpError, notFound } from "./http.ts";

const PAGE = 60;
export const MAX_BULK = 500;

type Fields = {
  title: string; description: string; author: string; source_url: string;
  license: License; license_note: string; ai: number; team: string | null; kind: Kind;
};
const LIMITS = { title: 160, description: 4000, author: 200, source_url: 1000, license_note: 4000 } as const;

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : undefined);

/** Only the fields that came, checked. The page's names on the left, the table's on the right. */
function readFields(raw: Record<string, unknown>): Partial<Fields> {
  const out: Partial<Fields> = {};
  const title = text(raw.title, LIMITS.title);
  if (title !== undefined) {
    if (!title) throw new HttpError(400, "Podaj nazwę.", "Enter a name.");
    out.title = title;
  }
  const url = text(raw.sourceUrl, LIMITS.source_url);
  if (url !== undefined) {
    if (url && !/^https?:\/\/\S+$/i.test(url)) throw new HttpError(400, "Link do źródła musi zaczynać się od https://", "The source link must start with https://");
    out.source_url = url;
  }
  const description = text(raw.description, LIMITS.description);
  if (description !== undefined) out.description = description;
  const author = text(raw.author, LIMITS.author);
  if (author !== undefined) out.author = author;
  const note = text(raw.licenseNote, LIMITS.license_note);
  if (note !== undefined) out.license_note = note;
  if (raw.license !== undefined) {
    if (!LICENSE_IDS.includes(raw.license as License)) throw new HttpError(400, "Wybierz licencję.", "Choose a licence.");
    out.license = raw.license as License;
  }
  if (raw.kind !== undefined) {
    if (!KIND_IDS.includes(raw.kind as Kind)) throw new HttpError(400, "Wybierz rodzaj.", "Choose a kind.");
    out.kind = raw.kind as Kind;
  }
  if (typeof raw.ai === "boolean") out.ai = Number(raw.ai);
  if (raw.team !== undefined) out.team = text(raw.team, 40) || null;
  return out;
}

const NUMBERS = ["seconds", "sampleRate", "channels", "bpm", "width", "height", "triangles", "materials", "animations"] as const;

/** Measured in the uploader's browser, so only plain numbers get through. */
function readInfo(raw: unknown): FileInfo {
  const from = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const info: FileInfo = {};
  for (const key of NUMBERS) {
    const value = from[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) info[key] = value;
  }
  if (Array.isArray(from.peaks)) {
    info.peaks = from.peaks.slice(0, 200).map((p) => Math.max(0, Math.min(100, Math.round(Number(p)) || 0)));
  }
  if (KEYS.includes(from.key as string)) info.key = from.key as string;
  if (Array.isArray(from.colors)) {
    const colors = COLOR_IDS.filter((c) => (from.colors as unknown[]).includes(c)).slice(0, 3);
    if (colors.length) info.colors = colors;
  }
  return info;
}

/** "90-110", "150-" or "-1" */
function readSpan(raw: string | undefined): [number, number] | null {
  const parts = /^([\d.]*)-([\d.]*)$/.exec(raw ?? "");
  if (!parts || !(parts[1] || parts[2])) return null;
  const span: [number, number] = [Number(parts[1] || 0), Number(parts[2] || 1e12)];
  return span.every(Number.isFinite) ? span : null;
}

const words = (name: string) => name.replace(/([a-z])([A-Z0-9])/g, "$1 $2");

export type Query = {
  q?: string; kind?: string; usage?: string; team?: string; tag?: string; author?: string;
  /** Spans, see readSpan(). */
  bpm?: string; length?: string; color?: string;
  collection?: string; mine?: boolean; favorite?: boolean; trash?: boolean; sort?: string; offset?: number;
};
/** An uploaded file ready to become a version: files.store() plus the browser's measurements. */
export type StoredFile = { upload: Row; versionId: string; info: unknown; thumb: boolean };

export class Library {
  readonly #db: Db;
  constructor(db: Db) { this.#db = db; }

  // ---- reading ----

  #where(query: Query, me: Me): { sql: string; args: SQLInputValue[] } {
    const parts = [query.trash ? "a.deleted_at IS NOT NULL" : "a.deleted_at IS NULL"];
    const args: SQLInputValue[] = [];
    const add = (sql: string, ...values: SQLInputValue[]) => { parts.push(sql); args.push(...values); };
    const tokens = plain(query.q ?? "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 12);
    if (tokens.length) add("a.id IN (SELECT asset_id FROM search WHERE search MATCH ?)", tokens.map((t) => `"${t}"*`).join(" "));
    if (query.usage && ["ok", "credit", "no"].includes(query.usage)) {
      const list = licensesFor(query.usage as Usage);
      add(`a.license IN (${list.map(() => "?").join()})`, ...list);
    }
    if (query.team) add("a.team = ?", query.team);
    if (query.author) add("a.author = ?", query.author);
    if (query.tag) add("a.id IN (SELECT asset_id FROM asset_tags WHERE tag = ?)", query.tag);
    if (query.collection) add("a.id IN (SELECT asset_id FROM collection_items WHERE collection_id = ?)", query.collection);
    const measured = (sql: string, ...values: SQLInputValue[]) => add(`EXISTS (SELECT 1 FROM versions m WHERE m.id = a.version_id AND ${sql})`, ...values);
    const bpm = readSpan(query.bpm);
    if (bpm) measured("json_extract(m.info, '$.bpm') >= ? AND json_extract(m.info, '$.bpm') < ?", ...bpm);
    const length = readSpan(query.length);
    if (length) measured("json_extract(m.info, '$.seconds') >= ? AND json_extract(m.info, '$.seconds') < ?", ...length);
    if (query.color) measured("EXISTS (SELECT 1 FROM json_each(m.info, '$.colors') WHERE value = ?)", query.color);
    if (query.mine) add("a.created_by = ?", me.id);
    if (query.favorite) add("a.id IN (SELECT asset_id FROM favorites WHERE user_id = ?)", me.id);
    return { sql: parts.join(" AND "), args };
  }

  list(query: Query, me: Me): AssetPage {
    const { sql, args } = this.#where(query, me);
    const kind = KIND_IDS.includes(query.kind as Kind) ? (query.kind as Kind) : null;
    const scope = kind ? `${sql} AND a.kind = ?` : sql;
    const scoped = kind ? [...args, kind] : args;
    const order = {
      name: "a.title COLLATE NOCASE, a.id", size: "v.size DESC, a.id", old: "a.created_at, a.id", changed: "a.updated_at DESC, a.id",
    }[query.sort ?? ""] ?? "a.created_at DESC, a.id";
    const offset = Math.max(0, Math.trunc(query.offset || 0));
    const kinds: AssetPage["kinds"] = {};
    for (const row of this.#db.all(`SELECT a.kind, COUNT(*) AS n FROM assets a WHERE ${sql} GROUP BY a.kind`, ...args)) kinds[row.kind as Kind] = row.n;
    return {
      items: this.#cards(`${scope} ORDER BY ${order} LIMIT ${PAGE} OFFSET ?`, [...scoped, offset], me),
      total: kind ? kinds[kind] ?? 0 : Object.values(kinds).reduce((a, b) => a + b, 0),
      kinds,
      // Only the first page draws the filters.
      tags: offset ? [] : this.#db.all(
        `SELECT t.tag, COUNT(*) AS count FROM asset_tags t JOIN assets a ON a.id = t.asset_id WHERE ${scope} GROUP BY t.tag ORDER BY count DESC, t.tag LIMIT 40`,
        ...scoped).map((r) => ({ tag: r.tag, count: r.count })),
    };
  }

  #cards(where: string, args: SQLInputValue[], me: Me): AssetCard[] {
    const rows = this.#db.all(
      `SELECT a.*, u.name AS by_name, v.n, v.name AS file_name, v.ext, v.size, v.thumb, v.info,
         (SELECT json_group_array(tag) FROM asset_tags WHERE asset_id = a.id) AS tags,
         EXISTS (SELECT 1 FROM favorites WHERE asset_id = a.id AND user_id = ?) AS favorite
       FROM assets a JOIN versions v ON v.id = a.version_id JOIN users u ON u.id = a.created_by WHERE ${where}`,
      me.id, ...args);
    return rows.map((r) => ({
      id: r.id, kind: r.kind, title: r.title, author: r.author, license: r.license, ai: r.ai === 1, team: r.team,
      tags: JSON.parse(r.tags), favorite: r.favorite === 1, createdAt: r.created_at, updatedAt: r.updated_at,
      deletedAt: r.deleted_at, createdBy: r.by_name,
      file: { id: r.version_id, n: r.n, name: r.file_name, ext: r.ext, size: r.size, thumb: r.thumb === 1, info: JSON.parse(r.info) },
    }));
  }

  detail(id: string, me: Me): AssetDetail {
    const [card] = this.#cards("a.id = ?", [id], me);
    if (!card) throw notFound();
    const row = this.#db.get("SELECT description, source_url, license_note, created_by FROM assets WHERE id = ?", id)!;
    return {
      ...card,
      description: row.description, sourceUrl: row.source_url, licenseNote: row.license_note,
      canDelete: me.staff || row.created_by === me.id,
      versions: this.#db.all("SELECT v.*, u.name AS by_name FROM versions v JOIN users u ON u.id = v.created_by WHERE asset_id = ? ORDER BY n DESC", id)
        .map((v) => ({ id: v.id, n: v.n, name: v.name, ext: v.ext, size: v.size, thumb: v.thumb === 1, info: JSON.parse(v.info), note: v.note, by: v.by_name, at: v.created_at })),
      collections: this.#db.all("SELECT c.id, c.name FROM collections c JOIN collection_items i ON i.collection_id = c.id WHERE i.asset_id = ? ORDER BY c.name", id) as { id: string; name: string }[],
      history: this.#db.all("SELECT h.action, h.at, u.name AS by_name FROM history h JOIN users u ON u.id = h.user_id WHERE asset_id = ? ORDER BY h.id DESC LIMIT 50", id)
        .map((h) => ({ action: h.action, by: h.by_name, at: h.at })),
    };
  }

  /** For the form's suggestions. */
  suggestions() {
    const list = (sql: string) => this.#db.all(sql).map((r) => r.v as string);
    return {
      tags: list("SELECT tag AS v FROM asset_tags GROUP BY tag ORDER BY COUNT(*) DESC LIMIT 300"),
      authors: list("SELECT author AS v FROM assets WHERE author <> '' GROUP BY author ORDER BY COUNT(*) DESC LIMIT 300"),
    };
  }

  used(): number {
    return this.#db.get("SELECT COALESCE(SUM(size), 0) AS n FROM (SELECT DISTINCT sha256, size FROM versions)")!.n;
  }

  duplicate(sha256: string) {
    const row = this.#db.get(
      "SELECT a.id, a.title, a.deleted_at FROM versions v JOIN assets a ON a.id = v.asset_id WHERE v.sha256 = ? ORDER BY a.deleted_at IS NOT NULL LIMIT 1", sha256);
    return row ? { id: row.id as string, title: row.title as string, deleted: row.deleted_at !== null } : null;
  }

  file(versionId: string): Row {
    const row = this.#db.get("SELECT sha256, name, ext, size FROM versions WHERE id = ?", versionId);
    if (!row) throw notFound();
    return row;
  }

  /**
   * The newest installer of the Windows app (desktop/), kept here like any
   * other asset. Only from administrators: everyone is offered to run it.
   */
  installer(): Session["installer"] {
    const row = this.#db.get(
      `SELECT v.id, v.name, v.size FROM assets a JOIN versions v ON v.id = a.version_id JOIN users u ON u.id = v.created_by
       WHERE a.deleted_at IS NULL AND u.staff = 1 AND v.name LIKE 'TSS Assets%setup%.exe' ORDER BY v.created_at DESC LIMIT 1`);
    return row ? { id: row.id, name: row.name, size: row.size } : null;
  }

  // ---- writing ----

  create(raw: Record<string, unknown>, file: StoredFile, me: Me): string {
    const f = readFields(raw);
    if (!f.title || !f.kind || !f.license) throw new HttpError(400, "Podaj nazwę, rodzaj i licencję.", "Enter a name, a kind and a licence.");
    const { title, kind, license } = f;
    const id = randomUUID();
    const now = new Date().toISOString();
    this.#db.tx(() => {
      this.#db.run(
        `INSERT INTO assets (id, kind, title, description, author, source_url, license, license_note, ai, team, version_id, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, kind, title, f.description ?? "", f.author ?? "", f.source_url ?? "", license, f.license_note ?? "", f.ai ?? 0, f.team ?? null,
        file.versionId, me.id, now, now);
      this.#addVersion(id, 1, file, "", me, now);
      this.#setTags(id, cleanTags(raw.tags));
      if (typeof raw.collection === "string" && raw.collection) this.#collect(raw.collection, id, now);
      this.#log(id, me, "added", now);
      this.#index(id);
    });
    return id;
  }

  #addVersion(assetId: string, n: number, { upload, versionId, info, thumb }: StoredFile, note: string, me: Me, now: string) {
    this.#db.run(
      `INSERT INTO versions (id, asset_id, n, sha256, crc32, name, ext, size, info, thumb, note, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      versionId, assetId, n, upload.sha256, upload.crc32, upload.name, extensionOf(upload.name), upload.size,
      JSON.stringify(readInfo(info)), Number(thumb), note, me.id, now);
    this.#db.run("DELETE FROM uploads WHERE id = ?", upload.id);
  }

  addVersion(id: string, file: StoredFile, note: unknown, me: Me): void {
    this.#db.tx(() => {
      this.#need(id);
      const n = this.#db.get("SELECT MAX(n) AS n FROM versions WHERE asset_id = ?", id)!.n + 1;
      const now = new Date().toISOString();
      this.#addVersion(id, n, file, text(note, 300) ?? "", me, now);
      this.#use(id, file.versionId, now);
      this.#log(id, me, "version", now);
    });
  }

  useVersion(id: string, versionId: string, me: Me): void {
    this.#db.tx(() => {
      this.#need(id);
      if (!this.#db.get("SELECT 1 FROM versions WHERE id = ? AND asset_id = ?", versionId, id)) throw notFound();
      const now = new Date().toISOString();
      this.#use(id, versionId, now);
      this.#log(id, me, "switched", now);
    });
  }

  #use(id: string, versionId: string, now: string) {
    this.#db.run("UPDATE assets SET version_id = ?, updated_at = ? WHERE id = ?", versionId, now, id);
    this.#index(id);
  }

  /** One change for one or many assets. addTags and removeTags keep the other tags, tags replaces them. */
  edit(ids: string[], raw: Record<string, unknown>, me: Me): void {
    const fields = Object.entries(readFields(raw));
    // Guessed by the uploader's browser, so people may correct it; empty clears it.
    const measured: [string, SQLInputValue][] = [];
    if (raw.bpm !== undefined) {
      const bpm = Number(raw.bpm);
      if (!(bpm >= 0 && bpm <= MAX_BPM)) throw new HttpError(400, `Tempo to liczba od 1 do ${MAX_BPM}.`, `Tempo is a number from 1 to ${MAX_BPM}.`);
      measured.push(["bpm", bpm || null]);
    }
    if (raw.key !== undefined) {
      if (raw.key !== "" && !KEYS.includes(raw.key as string)) throw new HttpError(400, "Wybierz tonację z listy.", "Choose a key from the list.");
      measured.push(["key", raw.key as string || null]);
    }
    this.#db.tx(() => {
      const now = new Date().toISOString();
      for (const id of ids) {
        this.#need(id);
        this.#db.run(`UPDATE assets SET ${fields.map(([k]) => `${k} = ?, `).join("")} updated_at = ? WHERE id = ?`,
          ...fields.map(([, v]) => v as SQLInputValue), now, id);
        for (const [name, value] of measured) {
          this.#db.run("UPDATE versions SET info = json_patch(info, json_object(?, ?)) WHERE id = (SELECT version_id FROM assets WHERE id = ?)", name, value, id);
        }
        if (raw.tags !== undefined) this.#setTags(id, cleanTags(raw.tags));
        for (const tag of cleanTags(raw.addTags)) this.#db.run("INSERT OR IGNORE INTO asset_tags (asset_id, tag) VALUES (?, ?)", id, tag);
        for (const tag of cleanTags(raw.removeTags)) this.#db.run("DELETE FROM asset_tags WHERE asset_id = ? AND tag = ?", id, tag);
        this.#log(id, me, "edited", now);
        this.#index(id);
      }
    });
  }

  /** To the bin and back. Files.clean() empties it after 30 days. */
  setDeleted(ids: string[], deleted: boolean, me: Me): void {
    this.#db.tx(() => {
      const now = new Date().toISOString();
      for (const id of ids) {
        const row = this.#need(id);
        if (deleted && !me.staff && row.created_by !== me.id) throw new HttpError(403, `„${row.title}” dodał ktoś inny. Usunąć może autor wpisu albo administrator.`, `Someone else added “${row.title}”. Only they or an administrator can delete it.`);
        this.#db.run("UPDATE assets SET deleted_at = ? WHERE id = ?", deleted ? now : null, id);
        this.#log(id, me, deleted ? "deleted" : "restored", now);
      }
    });
  }

  favorite(id: string, on: boolean, me: Me): void {
    this.#need(id);
    if (on) this.#db.run("INSERT OR IGNORE INTO favorites (user_id, asset_id) VALUES (?, ?)", me.id, id);
    else this.#db.run("DELETE FROM favorites WHERE user_id = ? AND asset_id = ?", me.id, id);
  }

  #need(id: string): Row {
    const row = this.#db.get("SELECT id, title, created_by FROM assets WHERE id = ?", id);
    if (!row) throw notFound();
    return row;
  }

  #setTags(id: string, tags: string[]) {
    this.#db.run("DELETE FROM asset_tags WHERE asset_id = ?", id);
    for (const tag of tags) this.#db.run("INSERT INTO asset_tags (asset_id, tag) VALUES (?, ?)", id, tag);
  }

  #log(id: string, me: Me, action: string, at: string) {
    this.#db.run("INSERT INTO history (asset_id, user_id, action, at) VALUES (?, ?, ?, ?)", id, me.id, action, at);
  }

  #index(id: string) {
    const a = this.#db.get(
      `SELECT a.title, a.description, a.author, a.kind, v.name,
         (SELECT group_concat(tag, ' ') FROM asset_tags WHERE asset_id = a.id) AS tags
       FROM assets a JOIN versions v ON v.id = a.version_id WHERE a.id = ?`, id)!;
    const body = [a.title, words(a.title), a.name, words(a.name), a.tags, a.author, a.description, ...Object.values(KINDS[a.kind as Kind].one)];
    this.#db.run("DELETE FROM search WHERE asset_id = ?", id);
    this.#db.run("INSERT INTO search (asset_id, body) VALUES (?, ?)", id, plain(body.filter(Boolean).join(" ")));
  }

  // ---- collections ----

  collections(me: Me): Collection[] {
    return this.#db.all(
      `SELECT c.*, COUNT(a.id) AS count, COALESCE(SUM(v.size), 0) AS size FROM collections c
       LEFT JOIN collection_items i ON i.collection_id = c.id
       LEFT JOIN assets a ON a.id = i.asset_id AND a.deleted_at IS NULL
       LEFT JOIN versions v ON v.id = a.version_id
       GROUP BY c.id ORDER BY c.name COLLATE NOCASE`)
      .map((c) => ({ id: c.id, name: c.name, description: c.description, count: c.count, size: c.size, canDelete: me.staff || c.created_by === me.id }));
  }

  saveCollection(id: string | null, raw: Record<string, unknown>, me: Me): string {
    const name = text(raw.name, 80);
    if (!name) throw new HttpError(400, "Podaj nazwę kolekcji.", "Enter a name for the collection.");
    const description = text(raw.description, 1000) ?? "";
    if (id) {
      if (!this.#db.run("UPDATE collections SET name = ?, description = ? WHERE id = ?", name, description, id)) throw notFound();
      return id;
    }
    const fresh = randomUUID();
    this.#db.run("INSERT INTO collections (id, name, description, created_by, created_at) VALUES (?, ?, ?, ?, ?)", fresh, name, description, me.id, new Date().toISOString());
    return fresh;
  }

  /** The assets stay in the library. */
  deleteCollection(id: string, me: Me): void {
    const row = this.#db.get("SELECT created_by FROM collections WHERE id = ?", id);
    if (!row) throw notFound();
    if (!me.staff && row.created_by !== me.id) throw new HttpError(403, "Kolekcję może usunąć ten, kto ją założył, albo administrator.", "Only the person who made this collection or an administrator can delete it.");
    this.#db.run("DELETE FROM collections WHERE id = ?", id);
  }

  setCollected(collection: string, ids: string[], inside: boolean): void {
    this.#db.tx(() => {
      const now = new Date().toISOString();
      for (const id of ids) {
        if (!inside) this.#db.run("DELETE FROM collection_items WHERE collection_id = ? AND asset_id = ?", collection, id);
        else { this.#need(id); this.#collect(collection, id, now); }
      }
    });
  }

  #collect(collection: string, asset: string, now: string) {
    if (!this.#db.get("SELECT 1 FROM collections WHERE id = ?", collection)) throw notFound();
    this.#db.run("INSERT OR IGNORE INTO collection_items (collection_id, asset_id, added_at) VALUES (?, ?, ?)", collection, asset, now);
  }

  collectionName(id: string): string {
    const row = this.#db.get("SELECT name FROM collections WHERE id = ?", id);
    if (!row) throw notFound();
    return row.name;
  }

  /** Everything needed to pack or sign the chosen assets, bin left out. */
  export(from: { collection: string } | { ids: string[] } | "all"): Row[] {
    const [where, args] = from === "all" ? ["1", []]
      : "collection" in from
      ? ["a.id IN (SELECT asset_id FROM collection_items WHERE collection_id = ?)", [from.collection]]
      : ["a.id IN (SELECT value FROM json_each(?))", [JSON.stringify(from.ids)]];
    return this.#db.all(
      `SELECT a.id, a.kind, a.title, a.author, a.source_url, a.license, a.license_note, a.ai, a.version_id, v.sha256, v.crc32, v.name, v.size, v.created_at
       FROM assets a JOIN versions v ON v.id = a.version_id WHERE ${where} AND a.deleted_at IS NULL ORDER BY a.kind, a.title COLLATE NOCASE`, ...args);
  }
}

const CREDIT_THESE = both("Do podpisania w napisach:", "Name these in the credits:");
const NOT_THESE = both("Uwaga, nie do wydania:", "Warning, not for release:");
const MISSING = {
  author: both("autora", "the author"), proof: both("dowodu licencji", "proof of the licence"), source: both("linku do źródła", "a link to the source"),
};

/** The text file that travels with the assets: whom to name and what must not go out. */
export function releaseNotes(rows: Row[], lang: Lang): string {
  const { credits, blocked } = report(rows, lang);
  return [
    credits && `${CREDIT_THESE[lang]}\n\n${credits}`,
    blocked.length > 0 && `${NOT_THESE[lang]}\n\n${blocked.map((b) => b.title).join("\n")}`,
  ].filter(Boolean).join("\n\n\n");
}

/** What stops a project from going out, and the names to put in its credits. */
export function report(rows: Row[], lang: Lang): CollectionReport {
  const usage = (r: Row) => LICENSES[r.license as License].usage;
  const missing = rows.flatMap((r) => {
    const what: string[] = [];
    if (usage(r) === "credit" && !r.author) what.push(MISSING.author[lang]);
    if (["permission", "bought", "free"].includes(r.license) && !r.license_note && !r.source_url) what.push(MISSING.proof[lang]);
    if (r.license.startsWith("cc-") && !r.source_url) what.push(MISSING.source[lang]);
    return what.length ? [{ id: r.id as string, title: r.title as string, what: lang === "pl" ? `Brakuje ${what.join(" i ")}` : `Missing: ${what.join(", ")}` }] : [];
  });
  return {
    blocked: rows.filter((r) => usage(r) === "no").map((r) => ({ id: r.id, title: r.title, license: r.license })),
    missing,
    ai: rows.filter((r) => r.ai === 1).length,
    credits: credits(rows.filter((r) => usage(r) === "credit"), lang),
  };
}

function credits(rows: Row[], lang: Lang): string {
  return KIND_IDS.flatMap((kind) => {
    const lines = rows.filter((r) => r.kind === kind).map((r) => {
      const license = LICENSES[r.license as License];
      const terms = r.license === "permission" ? both("za zgodą autora", "with the author's permission")[lang] : `${license.label[lang]}, ${license.url}`;
      return `"${r.title}" - ${r.author || both("autor nieznany", "author unknown")[lang]} (${terms})${r.source_url ? `\n  ${r.source_url}` : ""}`;
    });
    return lines.length ? [`${KINDS[kind].label[lang]}\n${lines.join("\n")}`] : [];
  }).join("\n\n");
}
