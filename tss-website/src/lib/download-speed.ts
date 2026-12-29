/** How fast a download goes, from its progress over the last few seconds. */

export type SpeedSample = { at: number; bytes: number };

const WINDOW_MS = 10_000;
/** Less than this says nothing yet. */
const MIN_MS = 2_000;

/** The samples to keep, with the new one. Starts over when the bytes go back. */
export function addSample(samples: SpeedSample[], sample: SpeedSample): SpeedSample[] {
  if (samples.length && sample.bytes < samples[samples.length - 1].bytes) return [sample];
  return [...samples.filter((s) => sample.at - s.at <= WINDOW_MS), sample];
}

/** Bytes per second; null while it is too early to say or nothing arrives. */
export function speedOf(samples: SpeedSample[]): number | null {
  if (samples.length < 2) return null;
  const [first, last] = [samples[0], samples[samples.length - 1]];
  const ms = last.at - first.at;
  return ms < MIN_MS || last.bytes === first.bytes ? null : ((last.bytes - first.bytes) * 1000) / ms;
}

/** Whole minutes left, at least 1. */
export function minutesLeft(bytesLeft: number, speed: number): number {
  return Math.max(1, Math.ceil(bytesLeft / speed / 60));
}
