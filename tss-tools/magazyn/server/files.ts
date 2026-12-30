// Files on the disk. A file is stored once under its SHA-256, so the same
// sample in ten assets takes space once, and a stored file never changes.
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { mkdir, readFile, rename, rm, stat, statfs, writeFile } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { join } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { crc32 } from "node:zlib";
import { CHUNK, type UploadState } from "../shared/api.ts";
import type { Config } from "./config.ts";
import type { Db, Row } from "./db.ts";
import { HttpError, notFound } from "./http.ts";

const DAY = 86_400_000;
const MAX_THUMB = 1024 * 1024;

export class Files {
  readonly #db: Db;
  readonly #config: Config;
  readonly #busy = new Set<string>();

  constructor(db: Db, config: Config) {
    this.#db = db;
    this.#config = config;
    for (const dir of ["files", "thumbs", "uploads", "backup"]) mkdirSync(join(config.dataDir, dir), { recursive: true });
  }

  blob(sha256: string) { return join(this.#config.dataDir, "files", sha256.slice(0, 2), sha256); }
  thumb(versionId: string) { return join(this.#config.dataDir, "thumbs", versionId); }
  #part(id: string) { return join(this.#config.dataDir, "uploads", id); }

  async free(): Promise<number> {
    const disk = await statfs(this.#config.dataDir);
    return Math.max(0, disk.bavail * disk.bsize - this.#config.keepFree);
  }

  async start(userId: string, name: string, size: number): Promise<UploadState> {
    if (!Number.isSafeInteger(size) || size <= 0) throw new HttpError(400, "Plik jest pusty.", "The file is empty.");
    if (size > this.#config.maxFile) throw new HttpError(413, "Plik jest za duży.", "The file is too large.");
    if (size > await this.free()) throw new HttpError(507, "Na dysku NAS-a kończy się miejsce.", "The NAS is running out of disk space.");
    const id = randomUUID();
    await writeFile(this.#part(id), "");
    this.#db.run("INSERT INTO uploads (id, user_id, name, size, created_at) VALUES (?, ?, ?, ?, ?)", id, userId, name, size, Date.now());
    return { id, received: 0, size };
  }

  upload(id: string, userId: string): Row {
    const row = this.#db.get("SELECT * FROM uploads WHERE id = ? AND user_id = ?", id, userId);
    if (!row) throw notFound();
    return row;
  }

  async state(id: string, userId: string): Promise<UploadState> {
    const { size } = this.upload(id, userId);
    return { id, size, received: (await stat(this.#part(id))).size };
  }

  /** One piece of the file. After a broken connection the page asks for state() and goes on from there. */
  async append(id: string, userId: string, offset: number, req: IncomingMessage): Promise<UploadState> {
    const { size } = this.upload(id, userId);
    return this.#alone(id, async () => {
      const { received } = await this.state(id, userId);
      if (offset !== received) throw new HttpError(409, "Ten kawałek już jest albo brakuje wcześniejszego.", "This piece is already here, or an earlier one is missing.");
      let left = Math.min(CHUNK, size - received);
      const limit = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          left -= chunk.length;
          if (left < 0) done(new HttpError(413, "Kawałek pliku jest za duży.", "This piece of the file is too large."));
          else done(null, chunk);
        },
      });
      await pipeline(req, limit, createWriteStream(this.#part(id), { flags: "a" }));
      return this.state(id, userId);
    });
  }

  /** Checksums of a finished upload: SHA-256 names the file, CRC-32 goes into ZIPs. */
  async finish(id: string, userId: string): Promise<string> {
    const row = this.upload(id, userId);
    if (row.sha256) return row.sha256;
    return this.#alone(id, async () => {
      const { received, size } = await this.state(id, userId);
      if (received !== size) throw new HttpError(409, "Plik nie doszedł w całości.", "The file did not arrive whole.");
      const sha = createHash("sha256");
      let crc = 0;
      for await (const chunk of createReadStream(this.#part(id), { highWaterMark: 1024 * 1024 }) as AsyncIterable<Buffer>) {
        sha.update(chunk);
        crc = crc32(chunk, crc);
      }
      const sha256 = sha.digest("hex");
      this.#db.run("UPDATE uploads SET sha256 = ?, crc32 = ? WHERE id = ?", sha256, crc, id);
      return sha256;
    });
  }

  /** Moves a finished upload to its place. The caller records it right after; clean() removes one nobody recorded. */
  async store(id: string, userId: string): Promise<Row> {
    const row = this.upload(id, userId);
    if (!row.sha256) throw new HttpError(409, "Plik nie doszedł w całości.", "The file did not arrive whole.");
    const target = this.blob(row.sha256);
    if (existsSync(target)) await rm(this.#part(id), { force: true });
    else {
      await mkdir(join(target, ".."), { recursive: true });
      await rename(this.#part(id), target);
    }
    return row;
  }

  async cancel(id: string, userId: string): Promise<void> {
    this.upload(id, userId);
    this.#db.run("DELETE FROM uploads WHERE id = ?", id);
    await rm(this.#part(id), { force: true });
  }

  /** The preview picture made by the uploader's browser. Returns false when there is none. */
  async saveThumb(versionId: string, base64: unknown): Promise<boolean> {
    if (typeof base64 !== "string" || !base64) return false;
    const data = Buffer.from(base64, "base64");
    if (data.length > MAX_THUMB || !imageType(data)) return false;
    await writeFile(this.thumb(versionId), data);
    return true;
  }

  async readThumb(versionId: string): Promise<{ data: Buffer; type: string }> {
    const data = await readFile(this.thumb(versionId)).catch(() => { throw notFound(); });
    return { data, type: imageType(data) ?? "application/octet-stream" };
  }

  async #alone<T>(id: string, work: () => Promise<T>): Promise<T> {
    if (this.#busy.has(id)) throw new HttpError(409, "Ten plik jest właśnie wysyłany.", "This file is being sent right now.");
    this.#busy.add(id);
    try { return await work(); } finally { this.#busy.delete(id); }
  }

  /**
   * Once a day: forgets what has been in the bin for 30 days, unfinished
   * uploads and files nobody uses, and keeps 14 daily copies of the database.
   */
  clean(now = Date.now()): void {
    const { dataDir } = this.#config;
    const old = (file: string) => now - statSync(file).mtimeMs > DAY;
    this.#db.run("DELETE FROM assets WHERE deleted_at < ?", new Date(now - 30 * DAY).toISOString());
    this.#db.run("DELETE FROM search WHERE asset_id NOT IN (SELECT id FROM assets)");
    this.#db.run("DELETE FROM sessions WHERE expires_at < ?", now);
    this.#db.run("DELETE FROM uploads WHERE created_at < ?", now - 2 * DAY);

    const known = (sql: string) => new Set(this.#db.all(sql).map((r) => r.k as string));
    const uploads = known("SELECT id AS k FROM uploads");
    for (const id of readdirSync(join(dataDir, "uploads"))) if (!uploads.has(id) && old(this.#part(id))) rmSync(this.#part(id));
    const versions = known("SELECT id AS k FROM versions");
    for (const id of readdirSync(join(dataDir, "thumbs"))) if (!versions.has(id) && old(this.thumb(id))) rmSync(this.thumb(id));
    // rename() keeps the upload's own time, so a file being saved right now could look old: uploads count as users too.
    const used = known("SELECT sha256 AS k FROM versions UNION SELECT sha256 FROM uploads WHERE sha256 IS NOT NULL");
    for (const dir of readdirSync(join(dataDir, "files"))) {
      for (const sha of readdirSync(join(dataDir, "files", dir))) if (!used.has(sha) && old(this.blob(sha))) rmSync(this.blob(sha));
    }

    const backups = join(dataDir, "backup");
    const today = join(backups, `magazyn-${new Date(now).toISOString().slice(0, 10)}.db`);
    if (!existsSync(today)) this.#db.run("VACUUM INTO ?", today);
    const copies = readdirSync(backups).filter((f) => /^magazyn-[\d-]{10}\.db$/.test(f)).sort();
    for (const file of copies.slice(0, -14)) rmSync(join(backups, file));
  }
}

function imageType(data: Buffer): string | null {
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  return null;
}
