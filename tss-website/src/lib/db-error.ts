// Supabase errors are plain objects; logged as-is the Next.js dev overlay
// shows them as "{}". One readable line instead, with the likely fix when
// the table or column is simply not there yet.
export function describeDbError(error: unknown): string {
  if (!error || typeof error !== "object") return String(error);
  const { code, message, hint } = error as { code?: string; message?: string; hint?: string };
  const text = [code, message, hint].filter(Boolean).join(" - ") || JSON.stringify(error);
  // PGRST205: table missing from the API's schema cache, 42P01/42703: table/column missing.
  if (code === "PGRST205" || code === "42P01" || code === "42703") {
    return `${text}. Run src/db/rebuild-all.sql in the Supabase SQL Editor of the project in NEXT_PUBLIC_SUPABASE_URL.`;
  }
  return text;
}
