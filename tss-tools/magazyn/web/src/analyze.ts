// Looks into a file before it is sent: how long, how big, what it looks
// like. The person's computer does it, so the NAS needs no ffmpeg and no
// memory for it. Whatever cannot be read simply goes without a preview.
import type { FileInfo } from "../../shared/api.ts";
import { mainColors } from "./colors.ts";
import { HIDDEN } from "./hidden.ts";
import { extensionOf, guessKind, MUSIC_FROM_SECONDS, VIEWABLE_MODELS } from "../../shared/catalog.ts";
import { forMusic, musicalKey, musicFromName, tempo } from "./music.ts";

export interface Analysis { info: FileInfo; thumb: Blob | null }

const THUMB = 480;
const PEAKS = 160;
const MB = 1024 * 1024;
/** Decoded sound takes many times more memory than the file. */
const MAX_DECODE = 150 * MB;
const MAX_MODEL = 300 * MB;
const TIME_LIMIT = 45_000;

export async function analyze(file: File): Promise<Analysis> {
  const nothing: Analysis = { info: {}, thumb: null };
  const limit = new Promise<Analysis>((done) => setTimeout(done, TIME_LIMIT, nothing));
  return Promise.race([look(file).catch(() => nothing), limit]);
}

async function look(file: File): Promise<Analysis> {
  const ext = extensionOf(file.name);
  switch (guessKind(file.name)) {
    case "sound": case "music": return { info: { ...await listen(file, ext), ...musicFromName(file.name) }, thumb: null };
    case "image": return picture(ext === "kra" ? await kritaPreview(file) : file, ext);
    case "video": return film(file);
    case "font": return { info: {}, thumb: await letters(file) };
    case "model":
      if (!VIEWABLE_MODELS.includes(ext) || file.size > MAX_MODEL) break;
      return (await import("./viewer.ts")).photograph(file, ext);
  }
  return { info: {}, thumb: null };
}

async function listen(file: File, ext: string): Promise<FileInfo> {
  if (file.size > MAX_DECODE) return { seconds: (await media("audio", file)).duration };
  const data = await file.arrayBuffer();
  // Decoding changes the sample rate, the header of a WAV still has the real one.
  const sampleRate = ext === "wav" && data.byteLength > 28 ? new DataView(data).getUint32(24, true) : undefined;
  const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  const step = Math.max(1, audio.length / PEAKS);
  const peaks = Array.from({ length: PEAKS }, (_, i) => {
    let top = 0;
    const end = Math.min(audio.length, Math.floor((i + 1) * step));
    for (const samples of channels) for (let s = Math.floor(i * step); s < end; s++) top = Math.max(top, Math.abs(samples[s]));
    return top;
  });
  const loudest = Math.max(...peaks, 1e-6);
  // A footstep has no tempo.
  const samples = audio.duration >= MUSIC_FROM_SECONDS ? forMusic(channels, audio.sampleRate) : null;
  return {
    ...(samples && { bpm: tempo(samples), key: musicalKey(samples) }),
    seconds: audio.duration, channels: audio.numberOfChannels, sampleRate, peaks: peaks.map((p) => Math.round((p / loudest) * 100)),
  };
}

function shrink(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(1, THUMB / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  // Pixel art stays sharp when it is not made smaller.
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}
const encode = (canvas: HTMLCanvasElement, quality = 0.85) => new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", quality));

async function withUrl<T>(file: Blob, use: (url: string) => Promise<T>): Promise<T> {
  const url = URL.createObjectURL(file);
  try { return await use(url); } finally { URL.revokeObjectURL(url); }
}

const picture = (file: Blob, ext: string): Promise<Analysis> => withUrl(file, async (url) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  // An SVG without a size has none of its own; it is drawn at the size of the picture.
  const { naturalWidth: w, naturalHeight: h } = image;
  const vector = ext === "svg";
  const scale = vector ? THUMB / Math.max(w || THUMB, h || THUMB) : 1;
  const small = shrink(image, (w || THUMB) * scale, (h || THUMB) * scale);
  const colors = mainColors(small.getContext("2d")!.getImageData(0, 0, small.width, small.height).data);
  return { info: { ...(vector ? {} : { width: w, height: h }), colors }, thumb: await encode(small) };
});

/** A Krita file is a ZIP with the finished picture inside. */
async function kritaPreview(file: File): Promise<Blob> {
  const { unzipSync } = await import("three/examples/jsm/libs/fflate.module.js");
  const names = ["mergedimage.png", "preview.png"];
  const inside = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => names.includes(f.name) });
  const data = names.map((n) => inside[n]).find(Boolean);
  if (!data) throw new Error("no preview");
  return new Blob([data as Uint8Array<ArrayBuffer>], { type: "image/png" });
}

function media<K extends "audio" | "video">(tag: K, file: File): Promise<HTMLElementTagNameMap[K]> {
  return new Promise((resolve, reject) => {
    const element = document.createElement(tag);
    const url = URL.createObjectURL(file);
    // Freed late: a video still reads from it to show a frame.
    setTimeout(() => URL.revokeObjectURL(url), TIME_LIMIT);
    element.preload = "auto";
    element.muted = true;
    element.addEventListener(tag === "video" ? "loadeddata" : "loadedmetadata", () => resolve(element), { once: true });
    element.addEventListener("error", () => reject(new Error("cannot read")), { once: true });
    element.src = url;
  });
}

async function film(file: File): Promise<Analysis> {
  const video = await media("video", file);
  const { duration, videoWidth: width, videoHeight: height } = video;
  await new Promise((done) => { video.addEventListener("seeked", done, { once: true }); video.currentTime = Math.min(duration * 0.1, 10) || 0; });
  return { info: { seconds: duration, width, height }, thumb: await encode(shrink(video, width, height)) };
}

async function letters(file: File): Promise<Blob | null> {
  const family = `upload-${crypto.randomUUID()}`;
  const face = await new FontFace(family, await file.arrayBuffer()).load();
  document.fonts.add(face);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = THUMB;
    canvas.height = THUMB * 0.75;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fffdf9";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#1a1a1a";
    context.textAlign = "center";
    context.font = `150px "${family}"`;
    context.fillText("Aa", canvas.width / 2, 185);
    context.font = `44px "${family}"`;
    context.fillText("Zażółć gęślą jaźń", canvas.width / 2, 285, canvas.width - 40);
    return await encode(canvas, 0.9);
  } finally { document.fonts.delete(face); }
}

export async function toBase64(blob: Blob | null): Promise<string | undefined> {
  if (!blob) return undefined;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

export interface Dropped { file: File; folders: string[] }

/** Files from a drop, also from whole folders, without system leftovers. */
export async function readDrop(transfer: DataTransfer): Promise<Dropped[]> {
  // The list empties after the first await, so the entries are taken at once.
  const entries = [...transfer.items].map((i) => i.webkitGetAsEntry()).filter((e) => e !== null);
  const found: Dropped[] = [];
  const walk = async (entry: FileSystemEntry, folders: string[]): Promise<void> => {
    if (HIDDEN.test(entry.name)) return;
    if (entry.isFile) {
      const file = await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no));
      if (file.size) found.push({ file, folders });
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      // A folder is read a hundred files at a time.
      const some = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
      if (!some.length) return;
      for (const child of some) await walk(child, [...folders, entry.name]);
    }
  };
  for (const entry of entries) await walk(entry, []);
  return found;
}

export const readPicked = (list: FileList): Dropped[] => [...list]
  .filter((file) => file.size && !HIDDEN.test(file.name))
  .map((file) => ({ file, folders: file.webkitRelativePath.split("/").slice(0, -1) }));
