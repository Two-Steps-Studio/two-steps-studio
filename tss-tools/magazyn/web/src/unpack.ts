// Opens ZIP packs before they are sent, so a pack from Kenney or itch.io
// becomes single assets with previews. The browser itself does the
// decompression, one file at a time.
import { detectLicense, type License } from "../../shared/catalog.ts";
import type { Dropped } from "./analyze.ts";
import { HIDDEN } from "./hidden.ts";

const MAX_FILES = 5000;

/** The files of a ZIP. Throws for one it cannot open whole: encrypted, over 4 GB or damaged. */
export async function unzip(zip: File, maxFile: number): Promise<Dropped[]> {
  const view = async (from: number, to: number) => new DataView(await zip.slice(from, to).arrayBuffer());
  // The list of files ends the ZIP, with up to 64 KB of comment after it.
  const tailAt = Math.max(0, zip.size - 65557);
  const tail = await view(tailAt, zip.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a ZIP");
  const count = tail.getUint16(end + 10, true);
  const listAt = tail.getUint32(end + 16, true);
  if (count > MAX_FILES || listAt === 0xffffffff) throw new Error("too large");
  const list = await view(listAt, listAt + tail.getUint32(end + 12, true));

  const root = zip.name.replace(/\.zip$/i, "");
  const files: Dropped[] = [];
  for (let i = 0, at = 0; i < count; i++) {
    if (list.getUint32(at, true) !== 0x02014b50) throw new Error("damaged");
    const flags = list.getUint16(at + 8, true);
    const method = list.getUint16(at + 10, true);
    const packed = list.getUint32(at + 20, true);
    const size = list.getUint32(at + 24, true);
    const [nameLength, extra, comment] = [28, 30, 32].map((o) => list.getUint16(at + o, true));
    const offset = list.getUint32(at + 42, true);
    const bytes = new Uint8Array(list.buffer, at + 46, nameLength);
    at += 46 + nameLength + extra + comment;

    const parts = decodeName(bytes).split(/[/\\]/).filter((p) => p && p !== "." && p !== "..");
    if (!size || !parts.length || parts.some((p) => HIDDEN.test(p))) continue;
    if (flags & 1 || (method !== 0 && method !== 8) || size > maxFile) throw new Error("cannot open");
    const head = await view(offset, offset + 30);
    const start = offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const data = zip.slice(start, start + packed);
    const blob = method === 0 ? data : await new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
    if (blob.size !== size) throw new Error("damaged");
    const name = parts.pop()!;
    // Many packs hold one folder with their own name; it says nothing twice.
    files.push({ file: new File([blob], name), folders: [root, ...parts.filter((p) => p !== root)] });
  }
  return files;
}

function decodeName(bytes: Uint8Array<ArrayBuffer>): string {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1250").decode(bytes); }
}

export interface PackLicense { license: License | null; text: string; from: string }
const LICENSE_FILE = /^(licen[cs]e|copying|ofl|credits|read ?me)\b[^/]*\.(txt|md)$|^(licen[cs]e|copying)$/i;

/** Takes licence notes out of the list and reads them. Two different licences give null: they need two uploads. */
export async function takeLicense(files: Dropped[]): Promise<{ files: Dropped[]; found: PackLicense[] }> {
  const found: PackLicense[] = [];
  const rest: Dropped[] = [];
  for (const d of files) {
    // Alone it is a file someone wants to keep, next to others it describes them.
    if (files.length === 1 || d.file.size > 100_000 || !LICENSE_FILE.test(d.file.name)) { rest.push(d); continue; }
    const text = (await d.file.text()).trim();
    const license = detectLicense(text);
    if (license || /^(licen|copying|ofl)/i.test(d.file.name)) found.push({ license, text: text.slice(0, 4000), from: d.file.name });
    else rest.push(d);
  }
  return { files: rest, found };
}

/** Everything that was dropped, with packs opened and licence notes read. A pack that cannot be opened stays a ZIP. */
export async function openPacks(dropped: Dropped[], unpack: boolean, maxFile: number, onFailed: (name: string) => void) {
  const out: Dropped[] = [];
  const found: PackLicense[] = [];
  for (const d of dropped) {
    let inside: Dropped[] = [];
    if (unpack && /\.zip$/i.test(d.file.name)) {
      try { inside = (await unzip(d.file, maxFile)).map((f) => ({ ...f, folders: [...d.folders, ...f.folders] })); } catch { onFailed(d.file.name); }
    }
    if (inside.length) {
      const pack = await takeLicense(inside);
      out.push(...pack.files);
      found.push(...pack.found);
    } else out.push(d);
  }
  // Folders unpacked earlier have their notes too.
  const rest = await takeLicense(out);
  return { files: rest.files, found: [...found, ...rest.found] };
}
