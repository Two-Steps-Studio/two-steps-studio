/** "1,2 GB", for the Polish-only admin panel. */
export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} ${units[unit]}`;
}
