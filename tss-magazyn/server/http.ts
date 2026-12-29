// The little of a web framework this server needs, on Node's own http.
import type { IncomingMessage, ServerResponse } from "node:http";
import { both, pickLang, type Lang, type Text } from "../shared/lang.ts";

/** An answer the person should see; anything else thrown is a 500. */
export class HttpError extends Error {
  readonly status: number;
  readonly text: Text;
  constructor(status: number, pl: string, en: string) { super(en); this.status = status; this.text = both(pl, en); }
}
export const notFound = () => new HttpError(404, "Nie ma czegoś takiego.", "There is nothing like that.");

export function json(res: ServerResponse, body: unknown, status = 200): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(text), "Cache-Control": "no-store" });
  res.end(text);
}

const MAX_JSON = 4 * 1024 * 1024;

export async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_JSON) throw new HttpError(413, "Za dużo danych.", "Too much data.");
    chunks.push(chunk);
  }
  try {
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch { /* answered below */ }
  throw new HttpError(400, "Niepoprawne dane.", "Invalid data.");
}

/** What the page asked for (a header, or ?lang= in a download link), else the browser's own language. */
export function readLang(req: IncomingMessage): Lang {
  const asked = new URLSearchParams(req.url?.split("?")[1]).get("lang") ?? req.headers["x-lang"];
  return asked === "pl" || asked === "en" ? asked : pickLang(req.headers["accept-language"]);
}

export function readCookie(req: IncomingMessage, name: string): string {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return "";
}

/** "bytes=a-b" of a file; null = send all of it, "bad" = 416. */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | null | "bad" {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start > end || start >= size ? "bad" : { start, end };
}

/** A download name that survives Polish letters and quotes. */
export function attachment(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
