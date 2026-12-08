import { NextResponse } from "next/server";
import { requireAuth, requireAdmin, isAuthError } from "@/lib/auth-helpers";
import { getProfileId } from "@/lib/profile-id";
import { createServiceClient } from "@/lib/supabase-server";
import {
  RECRUITMENT_STATUS,
  SUBMISSION_STATUSES,
  type QueueEntry,
  type SubmissionStatus,
} from "@/lib/submissions";

// One admin queue for everything people send in (decision 7): Współpraca
// submissions and recruitment applications, each kept in its own table.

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
  const [subs, recruits] = await Promise.all([
    db.from("submissions")
      .select("id, kind, name, email, discord, company, title, message, link, status, created_at")
      .order("created_at", { ascending: false })
      .limit(300),
    db.from("recruitment_applications")
      .select("id, type, name, email, discord, position, motivation, experience, portfolio, status, created_at")
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  if (subs.error) return NextResponse.json({ error: subs.error.message }, { status: 500 });

  const queue: QueueEntry[] = [
    ...(subs.data ?? []).map((s) => ({
      source: "submission" as const,
      id: s.id,
      kind: s.kind,
      name: s.company ? `${s.name} (${s.company})` : s.name,
      email: s.email,
      discord: s.discord,
      title: s.title,
      message: s.message,
      link: s.link,
      status: s.status,
      created_at: s.created_at,
    })),
    // Recruitment is optional here: the queue still works without that table.
    ...(recruits.data ?? []).map((r) => ({
      source: "recruitment" as const,
      id: r.id,
      kind: `recruitment:${r.type}`,
      name: r.name,
      email: r.email,
      discord: r.discord,
      title: r.position,
      message: `${r.motivation}\n\n${r.experience}`,
      link: r.portfolio,
      status: RECRUITMENT_STATUS.toQueue[r.status] ?? "new",
      created_at: r.created_at,
    })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return NextResponse.json({ queue });
}

export async function PATCH(request: Request) {
  const who = await admin();
  if ("error" in who) return who.error;
  const body = (await request.json().catch(() => null)) as
    | { source?: string; id?: string; status?: SubmissionStatus }
    | null;
  const status = body?.status;
  if (!body?.id || !status || !SUBMISSION_STATUSES.includes(status) || !["submission", "recruitment"].includes(body.source ?? "")) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const db = createServiceClient();
  const result =
    body.source === "submission"
      ? await db.from("submissions").update({ status, reviewed_by: who.id }).eq("id", body.id).select("id")
      : await db
          .from("recruitment_applications")
          .update({ status: RECRUITMENT_STATUS.fromQueue[status], reviewed_by: who.id, reviewed_at: new Date().toISOString() })
          .eq("id", body.id)
          .select("id");
  if (result.error) return NextResponse.json({ error: result.error.message }, { status: 500 });
  if (!result.data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
