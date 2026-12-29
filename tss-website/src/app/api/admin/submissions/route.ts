import { NextResponse } from "next/server";
import { requireAuth, requireAdmin, isAuthError } from "@/lib/auth-helpers";
import { getProfileId } from "@/lib/profile-id";
import { createServiceClient } from "@/lib/supabase-server";
import {
  SUBMISSION_STATUSES,
  type QueueEntry,
  type SubmissionStatus,
} from "@/lib/submissions";

// The admin queue of Współpraca submissions. Applications to the team have
// their own panel and steps: /admin/recruitment.

async function admin() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return { error: auth };
  const denied = requireAdmin(auth);
  if (denied) return { error: denied };
  return { id: getProfileId(auth.user) };
}

export async function GET() {
  const who = await admin();
  if ("error" in who) return who.error;
  const db = createServiceClient();
  const { data, error } = await db.from("submissions")
    .select("id, kind, name, email, discord, company, title, message, link, status, created_at")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const queue: QueueEntry[] = (data ?? []).map(({ company, ...s }) => ({ ...s, name: company ? `${s.name} (${company})` : s.name }));
  return NextResponse.json({ queue });
}

export async function PATCH(request: Request) {
  const who = await admin();
  if ("error" in who) return who.error;
  const body = (await request.json().catch(() => null)) as
    | { id?: string; status?: SubmissionStatus }
    | null;
  const status = body?.status;
  if (!body?.id || !status || !SUBMISSION_STATUSES.includes(status)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const db = createServiceClient();
  const result = await db.from("submissions").update({ status, reviewed_by: who.id }).eq("id", body.id).select("id");
  if (result.error) return NextResponse.json({ error: result.error.message }, { status: 500 });
  if (!result.data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
