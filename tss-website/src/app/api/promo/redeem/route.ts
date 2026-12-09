import { NextResponse } from "next/server";
import { getProfileId } from "@/lib/profile-id";
import { createClient, createServiceClient } from "@/lib/supabase-server";
import { checkRateLimit } from "@/lib/api-rate-limit";
import { serverError } from "@/lib/api-response";

// `error` stays the Polish text (the bot shows the same messages); `code`
// lets the page show it in the visitor's language.
type PromoError = "invalid" | "expired" | "used_up" | "already_used" | "sign_in" | "rate_limited" | "empty" | "unavailable";
const fail = (code: PromoError, error: string, status: number) => NextResponse.json({ error, code }, { status });

// Messages of redeem_promo_code() in tss-dc-bot/db/promo_codes_schema.sql.
const SQL_MESSAGE_CODES: Record<string, PromoError> = {
  "Nieprawidłowy kod.": "invalid",
  "Ten kod już wygasł.": "expired",
  "Ten kod został już w pełni wykorzystany.": "used_up",
  "Już wykorzystałeś ten kod.": "already_used",
};

export async function POST(request: Request) {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return fail("unavailable", "Usługa niedostępna", 503);
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return fail("sign_in", "Zaloguj się, żeby odebrać kod.", 401);
  }

  // Codes are short and guessable - without a limit a script could try
  // the whole space from one account.
  const rateLimit = checkRateLimit(`promo:${user.id}`, "promo");
  if (!rateLimit.allowed) {
    return fail("rate_limited", "Za dużo prób. Spróbuj za kilka minut.", 429);
  }

  const body = await request.json().catch(() => null);
  const code = body?.code;
  if (!code || typeof code !== "string") {
    return fail("empty", "Podaj kod.", 400);
  }

  // profiles.id is the Discord snowflake (see getProfileId) or,
  // for an email-registered account, its own Supabase Auth UUID - same
  // convention as the rest of the site (api/user/settings/route.ts).
  const discordId = getProfileId(user);

  const service = createServiceClient();
  const { data, error } = await service.rpc("redeem_promo_code", {
    p_user_id: discordId,
    p_code: code,
  });

  if (error) {
    if (error.code === "PGRST202" || error.code === "PGRST205") {
      return fail("unavailable", "Kody promocyjne nie są jeszcze skonfigurowane.", 503);
    }
    return serverError("[promo/redeem]", error);
  }

  const result = data?.[0];
  if (!result?.success) {
    const message = result?.message || "Nieprawidłowy kod.";
    return fail(SQL_MESSAGE_CODES[message] ?? "invalid", message, 400);
  }

  return NextResponse.json({
    rewardMoney: result.reward_money,
    rewardXp: result.reward_xp,
    newMoney: result.new_money,
  });
}
