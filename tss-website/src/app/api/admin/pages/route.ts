import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/admin-audit";
import { requireAdmin, requireAuth, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { describeDbError } from "@/lib/db-error";
import { PROJECT_VISIBILITIES } from "@/lib/projects";
import {
  createStudioPage, deleteStudioPage, getStudioPage, listStudioPages, saveStudioPage, setPageVisibility, studioPageSchema,
} from "@/lib/studio-pages";
import { createServiceClient } from "@/lib/supabase-server";

// The studio's project pages, ADMIN and up (src/lib/studio-pages.ts).

const idSchema = z.string().uuid();
const visibilitySchema = z.object({ visibility: z.enum(PROJECT_VISIBILITIES) });

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });
const missing = () => refuse("Nie ma takiej strony studia.", 404);
const hasGame = () => refuse("Ta strona należy do gry. Zmień to w Katalogu gier.", 409);

/** Checks the admin and ?id=, runs the handler and turns database errors into an answer. */
async function handle(
  request: Request,
  run: (db: ReturnType<typeof createServiceClient>, id: string | null, log: (action: string, target: string, detail: Record<string, unknown>) => Promise<void>) => Promise<NextResponse>,
) {
  const auth: AuthContext | NextResponse = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireAdmin(auth);
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get("id");
  if (id !== null && !idSchema.safeParse(id).success) return refuse("Bad request", 400);
  const db = createServiceClient();
  try {
    return await run(db, id, (action, target, detail) =>
      logAdminAction(db, { actorId: auth.profile?.id ?? auth.user.id, action, target, detail }));
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return refuse("Ten adres jest już zajęty.", 409);
    console.error("[admin/pages]", describeDbError(error));
    return refuse("Nie udało się zapisać.", 500);
  }
}

/** Every studio page, or with ?id= one of them in full. */
export const GET = (request: Request) =>
  handle(request, async (db, id) => {
    if (id === null) return NextResponse.json({ pages: await listStudioPages(db) });
    const found = await getStudioPage(db, id);
    return found ? NextResponse.json(found) : missing();
  });

/** Adds a page, or saves the one named by ?id=. */
export const PUT = (request: Request) =>
  handle(request, async (db, id, log) => {
    const parsed = studioPageSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse("Sprawdź pola: tytuł, adres i okładkę.", 400);
    const page = id === null ? await createStudioPage(db, parsed.data) : await saveStudioPage(db, id, parsed.data);
    if (!page) return missing();
    await log(id === null ? "page.create" : "page.update", page.slug, { title: page.title_pl });
    return NextResponse.json({ page });
  });

/** Shows or hides one page. */
export const PATCH = (request: Request) =>
  handle(request, async (db, id, log) => {
    const parsed = visibilitySchema.safeParse(await request.json().catch(() => null));
    if (id === null || !parsed.success) return refuse("Bad request", 400);
    const page = await setPageVisibility(db, id, parsed.data.visibility);
    if (page === "game") return hasGame();
    if (!page) return missing();
    await log(page.visibility === "private" ? "page.hide" : "page.show", page.slug, { title: page.title_pl });
    return NextResponse.json({ page });
  });

export const DELETE = (request: Request) =>
  handle(request, async (db, id, log) => {
    if (id === null) return refuse("Bad request", 400);
    const deleted = await deleteStudioPage(db, id);
    if (deleted === "game") return hasGame();
    if (!deleted) return missing();
    await log("page.delete", deleted.slug, { title: deleted.title });
    return NextResponse.json({ ok: true });
  });
