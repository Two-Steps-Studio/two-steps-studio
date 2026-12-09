// Supabase Auth answers in English. The codes people actually hit get a
// translation (auth.supabaseErrors in the locales); anything else keeps
// Supabase's own text rather than a vague "something went wrong".
const KNOWN_CODES = [
  "invalid_credentials",
  "email_not_confirmed",
  "over_request_rate_limit",
  "over_email_send_rate_limit",
  "weak_password",
  "same_password",
  "user_banned",
] as const;

export type AuthErrorCode = (typeof KNOWN_CODES)[number];

const isKnown = (code: string | undefined): code is AuthErrorCode =>
  (KNOWN_CODES as readonly string[]).includes(code ?? "");

/** The visitor-facing text for a Supabase Auth error. */
export function authErrorText(error: { code?: string; message: string }, texts: Record<AuthErrorCode, string>): string {
  return isKnown(error.code) ? texts[error.code] : error.message;
}
