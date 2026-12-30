// The parts of the page that only compute, without a browser.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { CollectionFile } from "../shared/api.ts";
import { detectLicense } from "../shared/catalog.ts";
import { pickLang } from "../shared/lang.ts";
import { colorName, mainColors } from "../web/src/colors.ts";
import { forMusic, musicalKey, musicFromName, tempo } from "../web/src/music.ts";
import { planSync, safeName, sha256, type Manifest } from "../web/src/sync-plan.ts";
import { takeLicense, unzip } from "../web/src/unpack.ts";

test("copying into a folder keeps paths and never touches what a person changed", async () => {
  const disk = new Map<string, string>();
  const look = async (path: string) => (disk.has(path) ? new Blob([disk.get(path)!]) : null);
  const file = async (id: string, name: string, text: string): Promise<CollectionFile> =>
    ({ id, version: `${id}-${text}`, kind: "sound", name, size: text.length, sha256: await sha256(new Blob([text])) });
  let manifest: Manifest | null = null;
  const run = async (files: [string, string, string][]) => {
    const texts = new Map(files.map(([id, , text]) => [id, text]));
    const plan = await planSync(await Promise.all(files.map((f) => file(...f))), manifest, look);
    const known: Manifest["files"] = { ...manifest?.files };
    for (const { file: f, path } of plan.write) disk.set(path, texts.get(f.id)!);
    for (const { file: f, path } of [...plan.write, ...plan.same]) known[f.id] = { path, sha256: f.sha256 };
    manifest = { collection: "c", name: "C", files: known };
    return { write: plan.write.map((w) => w.path), same: plan.same.length, edited: plan.edited, left: plan.left };
  };

  disk.set("Sounds/Rain.wav", "my own");
  assert.deepEqual((await run([["a", "step.wav", "one"], ["b", "STEP.wav", "two"], ["c", "Rain.wav", "rain"]])).write,
    ["Sounds/step.wav", "Sounds/STEP (2).wav", "Sounds/Rain (2).wav"]);
  assert.equal(disk.get("Sounds/Rain.wav"), "my own");
  assert.deepEqual(await run([["a", "step.wav", "one"], ["b", "STEP.wav", "two"], ["c", "Rain.wav", "rain"]]), { write: [], same: 3, edited: [], left: [] });

  // A new version under another name replaces the old file in its place.
  disk.set("Sounds/STEP (2).wav", "TWO by hand");
  const next = await run([["a", "step_final.wav", "one better"], ["b", "STEP.wav", "two better"], ["d", "step.wav", "third"]]);
  assert.deepEqual(next, { write: ["Sounds/step.wav", "Sounds/step (3).wav"], same: 0, edited: ["Sounds/STEP (2).wav"], left: ["Sounds/Rain (2).wav"] });
  assert.equal(disk.get("Sounds/step.wav"), "one better");
  assert.equal(disk.get("Sounds/STEP (2).wav"), "TWO by hand");

  // A colleague's commit brought the files but not the manifest.
  manifest = null;
  assert.deepEqual((await run([["a", "step.wav", "one better"]])).write, []);
  // A deleted file comes back.
  disk.delete("Sounds/step.wav");
  assert.deepEqual((await run([["a", "step.wav", "one better"]])).write, ["Sounds/step.wav"]);
});

test("names every system accepts", () => {
  assert.equal(safeName('a:b?"c".wav'), "a_b__c_.wav");
  assert.equal(safeName(".."), "plik");
  assert.equal(safeName("con.wav"), "_con.wav");
});

test("a ZIP pack becomes files, its licence is read", async () => {
  const dir = mkdtempSync(join(tmpdir(), "magazyn-zip-"));
  try {
    const make = `import sys,zipfile
z=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED)
z.writestr("Nature Kit/trees/oak.obj","v 0 0 0\\n"*500)
z.writestr(zipfile.ZipInfo("Nature Kit/żaba.png"),b"png")
z.writestr("Nature Kit/License.txt","Created by Kenney\\nLicense: (Creative Commons Zero, CC0)\\nhttp://creativecommons.org/publicdomain/zero/1.0/")
z.writestr("__MACOSX/._oak.obj","x"); z.writestr("Nature Kit/empty/",""); z.writestr("../../up.txt","up")
z.comment=b"hello"; z.close()`;
    const path = join(dir, "Nature Kit.zip");
    execFileSync("python3", ["-I", "-c", make, path]);
    const zip = new File([readFileSync(path)], "Nature Kit.zip");
    const { files, found } = await takeLicense(await unzip(zip, 1e6));
    assert.deepEqual(files.map((f) => [...f.folders, f.file.name].join("/")), ["Nature Kit/trees/oak.obj", "Nature Kit/żaba.png", "Nature Kit/up.txt"]);
    assert.equal(await files[0].file.text(), "v 0 0 0\n".repeat(500));
    assert.deepEqual(found.map((f) => [f.license, f.from]), [["cc0", "License.txt"]]);
    await assert.rejects(unzip(zip, 100), /cannot open/);
    await assert.rejects(unzip(new File(["not a zip at all, just text here"], "x.zip"), 1e6), /not a ZIP/);
  } finally { rmSync(dir, { recursive: true }); }
});

test("licences in people's words", () => {
  assert.equal(detectLicense("licensed under CC BY 3.0"), "cc-by");
  assert.equal(detectLicense("https://creativecommons.org/licenses/by-nc-sa/4.0/"), "cc-by-nc");
  assert.equal(detectLicense("CC-BY-SA 4.0"), "cc-by-sa");
  assert.equal(detectLicense("This Font Software is licensed under the SIL Open Font License, Version 1.1."), "ofl");
  assert.equal(detectLicense("Music is CC0, sounds are CC-BY 4.0"), null);
  assert.equal(detectLicense("All rights reserved. Made by Bytes."), null);
});

test("tempo and key", () => {
  const rate = 44100;
  // A kick on every beat, a quieter hat between them, chords that change every bar.
  const track = (bpm: number, chords: number[][], seconds = 30) => {
    const out = new Float32Array(rate * seconds);
    const beat = (60 / bpm) * rate;
    for (let i = 0; i < out.length; i++) {
      const [on, off] = [(i % beat) / rate, ((i + beat / 2) % beat) / rate];
      out[i] = 0.7 * Math.sin(2 * Math.PI * 55 * on) * Math.exp(-on * 18) + 0.15 * Math.sin(i * i) * Math.exp(-off * 60);
      for (const midi of chords[Math.floor(i / (beat * 4)) % chords.length]) out[i] += 0.08 * Math.sin((2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) * i) / rate);
    }
    return forMusic([out], rate);
  };
  const cMajor = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]];
  const aMinor = [[57, 60, 64], [62, 65, 69], [64, 68, 71], [57, 60, 64]];
  for (const bpm of [84, 128, 160]) { const found = tempo(track(bpm, cMajor)); assert.ok(Math.abs(found! - bpm) <= 1, `${bpm}: ${found}`); }
  assert.equal(musicalKey(track(120, cMajor)), "C");
  assert.equal(musicalKey(track(120, aMinor)), "Am");
  assert.equal(musicalKey(track(95, aMinor.map((c) => c.map((n) => n + 9)))), "F#m");
  let seed = 1;
  const noise = Float32Array.from({ length: rate * 60 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5));
  assert.equal(tempo(forMusic([noise], rate)), undefined);
  assert.equal(musicalKey(forMusic([noise], rate)), undefined);
  assert.deepEqual(musicFromName("Night_Loop_128bpm_F#m.wav"), { bpm: 128, key: "F#m" });
  assert.deepEqual(musicFromName("Theme 90 BPM Cmaj.mp3"), { bpm: 90, key: "C" });
  assert.deepEqual(musicFromName("Take 2 A man.wav"), {});
});

test("colours", () => {
  const names = { "#ff0000": "red", "#8b4513": "brown", "#1bbdbd": "teal", "#ffcb2f": "yellow", "#f7f4ee": "white", "#111111": "black", "#808080": "gray", "#2f6fe0": "blue", "#ffb6c1": "pink", "#ef8a34": "orange", "#2e7d32": "green", "#7a3fe0": "purple" };
  for (const [hex, name] of Object.entries(names)) assert.equal(colorName(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]), name, hex);
  const pixels = [...Array(70).fill([255, 0, 0, 255]), ...Array(25).fill([0, 0, 255, 255]), ...Array(5).fill([0, 255, 0, 255]), ...Array(200).fill([0, 0, 0, 0])].flat();
  assert.deepEqual(mainColors(new Uint8ClampedArray(pixels)), ["red", "blue"]);
});

test("Polish for Poles, English for the rest", () => {
  assert.deepEqual(["pl", "pl-PL,en;q=0.8", "", undefined, "en-US,pl;q=0.5", "de"].map(pickLang), ["pl", "pl", "pl", "pl", "en", "en"]);
});
