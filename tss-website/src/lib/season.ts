export type Season = "winter" | "spring" | "summer" | "autumn";

/** Meteorological seasons (northern hemisphere): Dec-Feb is winter, and so on. */
export function seasonOf(date: Date): Season {
  const m = date.getMonth();
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "autumn";
}
