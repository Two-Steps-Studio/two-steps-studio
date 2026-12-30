// A ZIP written straight to the connection, so a 20 GB collection needs no
// memory and no temporary file. Entries are stored, not compressed: sounds,
// pictures and films are already packed. Sizes and CRC-32 are known up front,
// which gives the browser a real progress bar.
import { createReadStream } from "node:fs";
import type { Writable } from "node:stream";
import { crc32 } from "node:zlib";
import { once } from "node:events";

export type ZipEntry = { name: string; size: number; crc32: number; date: Date } & ({ path: string } | { data: Buffer });

const BIG = 0xffffffff;
const UTF8 = 0x0800;

export const textEntry = (name: string, text: string, date = new Date()): ZipEntry => {
  const data = Buffer.from(text, "utf8");
  return { name, data, size: data.length, crc32: crc32(data), date };
};

/** Two files with one name in one folder become "a.wav" and "a (2).wav". */
export function uniqueNames(names: string[]): string[] {
  const taken = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf(".") > name.lastIndexOf("/") + 1 ? name.lastIndexOf(".") : name.length;
    let next = name;
    for (let i = 2; taken.has(next.toLowerCase()); i++) next = `${name.slice(0, dot)} (${i})${name.slice(dot)}`;
    taken.add(next.toLowerCase());
    return next;
  });
}

function dosTime(d: Date): number {
  const year = Math.max(1980, d.getFullYear());
  return ((((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) << 16
    | (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) >>> 0;
}

const zip64 = (...values: number[]) => {
  if (values.length === 0) return Buffer.alloc(0);
  const extra = Buffer.alloc(4 + values.length * 8);
  extra.writeUInt16LE(1, 0);
  extra.writeUInt16LE(values.length * 8, 2);
  values.forEach((v, i) => extra.writeBigUInt64LE(BigInt(v), 4 + i * 8));
  return extra;
};

function localHeader(e: ZipEntry): Buffer {
  const name = Buffer.from(e.name, "utf8");
  const big = e.size >= BIG;
  const extra = zip64(...(big ? [e.size, e.size] : []));
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0);
  h.writeUInt16LE(big ? 45 : 20, 4);
  h.writeUInt16LE(UTF8, 6);
  h.writeUInt32LE(dosTime(e.date), 10);
  h.writeUInt32LE(e.crc32, 14);
  h.writeUInt32LE(big ? BIG : e.size, 18);
  h.writeUInt32LE(big ? BIG : e.size, 22);
  h.writeUInt16LE(name.length, 26);
  h.writeUInt16LE(extra.length, 28);
  return Buffer.concat([h, name, extra]);
}

function centralHeader(e: ZipEntry, offset: number): Buffer {
  const name = Buffer.from(e.name, "utf8");
  const big = e.size >= BIG;
  const far = offset >= BIG;
  const extra = zip64(...(big ? [e.size, e.size] : []), ...(far ? [offset] : []));
  const h = Buffer.alloc(46);
  h.writeUInt32LE(0x02014b50, 0);
  h.writeUInt16LE(45, 4);
  h.writeUInt16LE(big || far ? 45 : 20, 6);
  h.writeUInt16LE(UTF8, 8);
  h.writeUInt32LE(dosTime(e.date), 12);
  h.writeUInt32LE(e.crc32, 16);
  h.writeUInt32LE(big ? BIG : e.size, 20);
  h.writeUInt32LE(big ? BIG : e.size, 24);
  h.writeUInt16LE(name.length, 28);
  h.writeUInt16LE(extra.length, 30);
  h.writeUInt32LE(far ? BIG : offset, 42);
  return Buffer.concat([h, name, extra]);
}

function ending(count: number, size: number, offset: number): Buffer {
  const end = Buffer.alloc(22);
  const many = count >= 0xffff || size >= BIG || offset >= BIG;
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(many ? 0xffff : count, 8);
  end.writeUInt16LE(many ? 0xffff : count, 10);
  end.writeUInt32LE(many ? BIG : size, 12);
  end.writeUInt32LE(many ? BIG : offset, 16);
  if (!many) return end;
  const wide = Buffer.alloc(56);
  wide.writeUInt32LE(0x06064b50, 0);
  wide.writeBigUInt64LE(44n, 4);
  wide.writeUInt16LE(45, 12);
  wide.writeUInt16LE(45, 14);
  wide.writeBigUInt64LE(BigInt(count), 24);
  wide.writeBigUInt64LE(BigInt(count), 32);
  wide.writeBigUInt64LE(BigInt(size), 40);
  wide.writeBigUInt64LE(BigInt(offset), 48);
  const locator = Buffer.alloc(20);
  locator.writeUInt32LE(0x07064b50, 0);
  locator.writeBigUInt64LE(BigInt(offset + size), 8);
  locator.writeUInt32LE(1, 16);
  return Buffer.concat([wide, locator, end]);
}

export function planZip(entries: ZipEntry[]) {
  let offset = 0;
  const locals = entries.map((e) => {
    const header = localHeader(e);
    const at = offset;
    offset += header.length + e.size;
    return { header, at };
  });
  const central = Buffer.concat(entries.map((e, i) => centralHeader(e, locals[i].at)));
  const tail = Buffer.concat([central, ending(entries.length, central.length, offset)]);

  return {
    size: offset + tail.length,
    async writeTo(out: Writable): Promise<void> {
      const gone = new AbortController();
      out.once("close", () => gone.abort());
      const write = async (chunk: Buffer) => {
        if (gone.signal.aborted) throw new Error("connection closed");
        if (!out.write(chunk)) await once(out, "drain", { signal: gone.signal });
      };
      for (const [i, entry] of entries.entries()) {
        await write(locals[i].header);
        if ("data" in entry) await write(entry.data);
        else for await (const chunk of createReadStream(entry.path, { highWaterMark: 256 * 1024 }) as AsyncIterable<Buffer>) await write(chunk);
      }
      await write(tail);
      out.end();
    },
  };
}
