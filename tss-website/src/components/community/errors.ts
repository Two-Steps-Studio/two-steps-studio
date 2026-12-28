import { RATE_LIMIT_CODE } from "@/lib/community";

type Texts = { rateLimited: string; error: string; notAllowed: string };

/** What to tell the person when a community write fails. */
export function writeErrorText(error: { code?: string } | null, t: Texts): string {
  if (error?.code === RATE_LIMIT_CODE) return t.rateLimited;
  if (error?.code === "42501") return t.notAllowed;
  return t.error;
}
