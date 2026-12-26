/** A local date as the "YYYY-MM-DD" of date inputs (toISOString would shift it to UTC). */
export function toDay(d: Date): string {
  return `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The days a month's calendar page shows: whole weeks, Monday first. */
export function monthDays(month: Date): Date[] {
  const [y, m] = [month.getFullYear(), month.getMonth()];
  const before = (new Date(y, m, 1).getDay() + 6) % 7;
  const length = new Date(y, m + 1, 0).getDate();
  return Array.from({ length: Math.ceil((before + length) / 7) * 7 }, (_, i) => new Date(y, m, 1 - before + i));
}
