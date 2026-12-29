// Tempo and key of a track, worked out from the sound itself. It is a guess
// (a slow track can come out twice as fast), so people can correct both.
import { KEYS, MAX_BPM } from "../../shared/catalog.ts";

/** In-place FFT; the length is a power of two. */
function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j], im[i], im[j]] = [re[j], re[i], im[j], im[i]];
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    for (let k = 0; k < half; k++) {
      const cos = Math.cos((-2 * Math.PI * k) / size);
      const sin = Math.sin((-2 * Math.PI * k) / size);
      for (let a = k; a < n; a += size) {
        const b = a + half;
        const x = re[b] * cos - im[b] * sin;
        const y = re[b] * sin + im[b] * cos;
        re[b] = re[a] - x; im[b] = im[a] - y;
        re[a] += x; im[a] += y;
      }
    }
  }
}

function spectra(samples: Float32Array, size: number, hop: number, use: (magnitude: Float32Array) => void) {
  const window = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  const magnitude = new Float32Array(size / 2);
  for (let at = 0; at + size <= samples.length; at += hop) {
    for (let i = 0; i < size; i++) re[i] = samples[at + i] * window[i];
    im.fill(0);
    fft(re, im);
    for (let i = 0; i < size / 2; i++) magnitude[i] = Math.hypot(re[i], im[i]);
    use(magnitude);
  }
}

/** 11 kHz keeps the beat and the notes and is four times less work. */
const RATE = 11025;
const LONGEST = 100;

/** One channel, about 100 s from the middle. */
export function forMusic(channels: Float32Array[], sampleRate: number): Float32Array {
  const step = sampleRate / RATE;
  const length = Math.min(Math.floor(channels[0].length / step), LONGEST * RATE);
  const start = Math.floor((channels[0].length - length * step) / 2);
  return Float32Array.from({ length }, (_, i) => {
    let sum = 0;
    const from = start + Math.floor(i * step);
    const to = Math.max(from + 1, start + Math.floor((i + 1) * step));
    for (const c of channels) for (let s = from; s < to; s++) sum += c[s] ?? 0;
    return sum / ((to - from) * channels.length);
  });
}

export function tempo(samples: Float32Array): number | undefined {
  const hop = 64;
  // How much louder each moment is than the one before, over all pitches.
  const onsets: number[] = [];
  let before: Float32Array | null = null;
  spectra(samples, 512, hop, (m) => {
    const now = m.map((v) => Math.log1p(v * 10));
    let rise = 0;
    if (before) for (let i = 0; i < now.length; i++) rise += Math.max(0, now[i] - before[i]);
    onsets.push(rise);
    before = now;
  });
  const mean = onsets.reduce((a, b) => a + b, 0) / onsets.length;
  const flux = onsets.map((v) => v - mean);
  const perMinute = (60 * RATE) / hop;
  const longest = Math.ceil((perMinute / 50) * 4) + 2;
  if (flux.length < longest * 2) return undefined;
  const match = Array.from({ length: longest }, (_, lag) => {
    let sum = 0;
    for (let i = lag; i < flux.length; i++) sum += flux[i] * flux[i - lag];
    return sum / (flux.length - lag);
  });
  if (match[0] <= 0) return undefined;
  const at = (lag: number) => {
    const i = Math.floor(lag);
    return (match[i] ?? 0) * (1 - lag + i) + (match[i + 1] ?? 0) * (lag - i);
  };
  // A tempo fits when one, two and four beats later the sound repeats. The
  // curve prefers what people usually tap along to.
  let best = { bpm: 0, score: 0, fit: 0 };
  for (let bpm = 60; bpm <= 200; bpm += 0.1) {
    const beat = perMinute / bpm;
    const fit = (at(beat) + at(beat * 2) + at(beat * 4)) / 3 / match[0];
    const score = fit * Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.8) ** 2);
    if (score > best.score) best = { bpm, score, fit };
  }
  // Rain or a drone has no beat to speak of.
  return best.fit > 0.12 ? Math.round(best.bpm) : undefined;
}

// How much each of the 12 notes counts in a major and a minor key (Krumhansl and Kessler).
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function likeness(a: number[], b: number[]) {
  const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const [ma, mb] = [mean(a), mean(b)];
  let [ab, aa, bb] = [0, 0, 0];
  for (let i = 0; i < a.length; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

export function musicalKey(samples: Float32Array): string | undefined {
  const size = 8192;
  const notes = new Array<number>(12).fill(0);
  const [from, to] = [Math.ceil((65 * size) / RATE), Math.floor((2000 * size) / RATE)];
  spectra(samples, size, size, (m) => {
    let top = 0;
    for (let i = from; i < to; i++) top = Math.max(top, m[i]);
    for (let i = from; i < to; i++) {
      // Only clear peaks: noise between the notes says nothing about the key.
      if (m[i] < top * 0.1 || m[i] <= m[i - 1] || m[i] < m[i + 1]) continue;
      const pitch = Math.round(69 + 12 * Math.log2((i * RATE) / size / 440));
      notes[pitch % 12] += Math.sqrt(m[i] / top);
    }
  });
  let best = { key: "", score: 0 };
  for (let root = 0; root < 12; root++) {
    const turned = notes.map((_, i) => notes[(i + root) % 12]);
    for (const [minor, profile] of [MAJOR, MINOR].entries()) {
      const score = likeness(turned, profile);
      if (score > best.score) best = { key: KEYS[root * 2 + minor], score };
    }
  }
  return best.score > 0.5 ? best.key : undefined;
}

/** "Loop_128bpm_F#m.wav": the author knows better than any analysis. */
export function musicFromName(name: string): { bpm?: number; key?: string } {
  const bpm = Number(/(?<!\d)(\d{2,3})[ _-]?bpm(?![a-z])/i.exec(name)?.[1]);
  const key = /(?:^|[ _\-([])([A-G]#?)(m|min|minor|maj|major)(?=$|[ _\-.)\]])/.exec(name);
  return {
    ...(bpm >= 40 && bpm <= MAX_BPM ? { bpm } : {}),
    ...(key && KEYS.includes(key[1]) ? { key: key[1] + (key[2].startsWith("maj") ? "" : "m") } : {}),
  };
}
