import assert from "node:assert/strict";
import { test } from "node:test";
import { planZip, uniqueNames, type ZipEntry } from "../server/zip.ts";
import { parseRange } from "../server/http.ts";
import { cleanTags, guessKind, plain } from "../shared/catalog.ts";

test("a file over 4 GB gets 64-bit sizes", () => {
  const entry = (name: string, size: number): ZipEntry => ({ name, size, crc32: 1, date: new Date(2026, 0, 1), path: "none" });
  const small = planZip([entry("a", 10)]);
  assert.equal(small.size, 30 + 1 + 10 + 46 + 1 + 22);
  const big = 5 * 1024 ** 3;
  // Local and central header with 16 more bytes of sizes each, 8 of offset for "b", and the 64-bit ending.
  const wide = planZip([entry("a", big), entry("b", 1)]);
  assert.equal(wide.size, (30 + 1 + 20 + big) + (30 + 1 + 1) + (46 + 1 + 20) + (46 + 1 + 12) + 56 + 20 + 22);
});

test("names stay different on Windows too", () => {
  assert.deepEqual(uniqueNames(["x/A.wav", "x/a.wav", "x/a.wav", "y/a.wav", "x/.env", "x/.env"]), ["x/A.wav", "x/a (2).wav", "x/a (3).wav", "y/a.wav", "x/.env", "x/.env (2)"]);
});

test("ranges", () => {
  assert.deepEqual(parseRange("bytes=0-1", 10), { start: 0, end: 1 });
  assert.deepEqual(parseRange("bytes=-3", 10), { start: 7, end: 9 });
  assert.deepEqual(parseRange("bytes=5-99", 10), { start: 5, end: 9 });
  assert.equal(parseRange("bytes=10-", 10), "bad");
  assert.equal(parseRange("bytes=-", 10), null);
  assert.equal(parseRange(undefined, 10), null);
});

test("kinds, tags and Polish letters", () => {
  assert.equal(guessKind("step.WAV", 1), "sound");
  assert.equal(guessKind("theme.wav", 120), "music");
  assert.equal(guessKind("tree.fbx"), "model");
  assert.equal(guessKind("pack.unitypackage"), "other");
  assert.equal(plain("ŻÓŁĆ"), "zolc");
  assert.deepEqual(cleanTags(["#Las", "las ", "", 5, "nocne  niebo"]), ["las", "nocne niebo"]);
});
