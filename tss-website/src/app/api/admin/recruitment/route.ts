import { NextResponse } from "next/server";
import { logAdminAction } from "@/lib/admin-audit";
import { ROLE_COLUMNS, isDecided, isMissingRecruitmentSql } from "@/lib/recruitment";
import { applicationPatchSchema } from "@/lib/recruitment-schema";
import { areasInScope } from "@/lib/recruitment-server";
import { createServiceClient } from "@/lib/supabase-server";
import { requireTeamScope } from "@/lib/team-access-server";

// /admin/recruitment: ADMIN and up see every application, a team lead only
// the ones to their department (kenic, 2026-12-29). The table is closed to
// the browser, so both reads and writes go through the service role here.

export async function GET() {
  const scope = await requireTeamScope();
  if (scope instanceof NextResponse) return scope;
  const db = createServiceClient();
  const areas = await areasInScope(scope);

  let query = db.from("recruitment_applications").select("*").order("created_at", { ascending: false }).limit(300);
  if (areas) query = query.in("area", areas);
  const [applications, roles] = await Promise.all([
    query,
    scope.isAdmin
      ? db.from("recruitment_roles").select(ROLE_COLUMNS).order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const missingSql = isMissingRecruitmentSql(roles.error) || (!!areas && isMissingRecruitmentSql(applications.error));
  const failed = [applications.error, roles.error].find((e) => e && !isMissingRecruitmentSql(e));
  if (failed) return NextResponse.json({ error: failed.message }, { status: 500 });

  const rows = applications.data ?? [];
  const reviewerIds = [...new Set(rows.map((r) => r.reviewed_by as string | null).filter((id): id is string => !!id))];
  const { data: people } = reviewerIds.length
    ? await db.from("profiles").select("id, username").in("id", reviewerIds)
    : { data: [] };
  const nameOf = new Map((people ?? []).map((p) => [p.id as string, p.username as string | null]));

  return NextResponse.json({
    isAdmin: scope.isAdmin,
    missingSql,
    roles: roles.data ?? [],
    applications: rows.map(({ reviewed_by, ...a }) => ({ ...a, reviewer: nameOf.get(reviewed_by) ?? null })),
  });
}

export async function PATCH(request: Request) {
  const scope = await requireTeamScope();
  if (scope instanceof NextResponse) return scope;
  const parsed = applicationPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { id, ...change } = parsed.data;
  // Moving someone to another department takes them out of a lead's sight.
  if (change.area && !scope.isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = createServiceClient();
  const areas = await areasInScope(scope);
  const actorId = scope.auth.profile?.id ?? null;
  let update = db.from("recruitment_applications").update({
    ...change,
    // The 12-month retention counts from the decision.
    ...(change.status && { reviewed_by: actorId, reviewed_at: isDecided(change.status) ? new Date().toISOString() : null }),
  }).eq("id", id);
  if (areas) update = update.in("area", areas);
  const { data, error } = await update.select("id");
  if (isMissingRecruitmentSql(error)) return NextResponse.json({ error: "Najpierw wklej src/db/rebuild-all.sql w Supabase." }, { status: 409 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // No note text in the log: it would outlive the application.
  await logAdminAction(db, {
    actorId: actorId ?? scope.auth.user.id, action: "recruitment.application", target: id,
    detail: { ...(change.status && { status: change.status }), ...(change.area && { area: change.area }), ...(change.staff_note !== undefined && { note: true }) },
  });
  return NextResponse.json({ reviewer: scope.auth.profile?.username ?? null });
}
