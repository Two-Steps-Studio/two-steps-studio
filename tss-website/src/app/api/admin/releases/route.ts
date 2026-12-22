import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { logAdminAction } from "@/lib/admin-audit";
import { desktopBuildRefusal } from "@/lib/releases";
import { getReleasesOverview, publishDraft, runDesktopBuild } from "@/lib/releases-server";

// Desktop app and audio plugin releases from the panel (/admin/releases).
// GET for admins; building and publishing reach every user, so Owner only.

export async function GET() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireRole(auth, "ADMIN");
  if (denied) return denied;
  return NextResponse.json({ ...(await getReleasesOverview()), canRelease: auth.roles.includes("OWNER") });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireRole(auth, "OWNER");
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as { action?: unknown; repo?: unknown; release_id?: unknown } | null;
  const actorId = auth.profile?.id || auth.user.id;
  const db = createServiceClient();

  try {
    if (body?.action === "build_desktop") {
      const overview = await getReleasesOverview();
      if (!overview.desktop) return NextResponse.json({ error: "GitHub nie odpowiada albo brak tokenu" }, { status: 503 });
      const refusal = desktopBuildRefusal(overview.desktop);
      if (refusal) return NextResponse.json({ error: refusal }, { status: 409 });
      await runDesktopBuild();
      await logAdminAction(db, { actorId, action: "release.desktop.build", target: overview.desktop.mainVersion ?? "" });
      return NextResponse.json({ ok: true });
    }
    if (body?.action === "publish" && (body.repo === "desktop" || body.repo === "plugins") && Number.isSafeInteger(body.release_id)) {
      const tag = await publishDraft(body.repo, body.release_id as number);
      await logAdminAction(db, { actorId, action: `release.${body.repo}.publish`, target: tag });
      return NextResponse.json({ ok: true, tag });
    }
  } catch (error) {
    console.error("[admin/releases]", error);
    const message = error instanceof Error && !error.message.startsWith("GitHub") ? error.message : "GitHub odmówił. Sprawdź token (Actions i Contents: zapis).";
    return NextResponse.json({ error: message }, { status: 502 });
  }
  return NextResponse.json({ error: "Bad request" }, { status: 400 });
}
