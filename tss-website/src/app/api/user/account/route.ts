import { NextResponse } from "next/server";
import { getProfileId } from "@/lib/profile-id";
import { requireAuth, isAuthError } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { checkRateLimit } from "@/lib/api-rate-limit";

export const dynamic = "force-dynamic";

// Words the user types to confirm, one per site language.
const CONFIRM_WORDS = new Set(["USUŃ", "DELETE"]);

/**
 * Deletes the signed-in user's account (GDPR art. 17, App Store 5.1.1(v)).
 *
 * Deleting the profiles row is enough for the user's data: every table
 * that points at profiles uses ON DELETE CASCADE (their own rows: posts,
 * inventory, fishing, sessions...) or ON DELETE SET NULL (shared rows such
 * as projects they once edited). Then the avatar files and the Supabase
 * Auth user go, so the email can register again from scratch.
 */
export async function DELETE(request: Request) {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const { user } = auth;

  const rateLimit = checkRateLimit(`account-delete:${user.id}`, "admin");
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "too_many_requests" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const confirm = typeof body?.confirm === "string" ? body.confirm.trim().toUpperCase() : "";
  if (!CONFIRM_WORDS.has(confirm)) {
    return NextResponse.json({ error: "confirmation_required" }, { status: 400 });
  }

  let admin;
  try {
    admin = createServiceClient();
  } catch {
    return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
  }

  // A Discord account's profile is keyed by its Discord id, an email
  // account's by its auth id - remove whichever exists.
  const profileIds = Array.from(new Set([getProfileId(user), user.id]));

  // Real money stays with the user: an account holding a PLN balance is
  // not deleted silently, the user has to contact us to settle it first.
  const { data: balances, error: balanceError } = await admin
    .from("profiles")
    .select("pln_balance")
    .in("id", profileIds);
  // Fail closed: if the balance can't be read, nothing is deleted. Only a
  // database without the pln_balance column (42703) has no balance to lose.
  if (balanceError && balanceError.code !== "42703") {
    console.error("[account] balance check failed:", balanceError);
    return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
  }
  if ((balances || []).some((row: { pln_balance?: number | string | null }) => Number(row.pln_balance) > 0)) {
    return NextResponse.json({ error: "balance_not_empty" }, { status: 409 });
  }

  for (const id of profileIds) {
    const { data: files } = await admin.storage.from("avatars").list(id, { limit: 1000 });
    if (files?.length) {
      await admin.storage.from("avatars").remove(files.map((file) => `${id}/${file.name}`));
    }
  }

  const { error: profileError } = await admin.from("profiles").delete().in("id", profileIds);
  if (profileError) {
    console.error("[account-delete] profile delete failed:", profileError.message);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }

  const { error: authError } = await admin.auth.admin.deleteUser(user.id);
  if (authError) {
    console.error("[account-delete] auth user delete failed:", authError.message);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
