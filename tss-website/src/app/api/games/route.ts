import { NextResponse } from "next/server";
import { serverError } from "@/lib/api-response";
import { createClient, createServiceClient } from "@/lib/supabase-server";
import { requireAuth, requireAdmin, isAuthError } from "@/lib/auth-helpers";
import { deleteGame } from "@/lib/delete-game";
import { syncGamePage, type GameRow } from "@/lib/game-page";
import type { Game, GameCategory, GameStatus, GameWithDetails } from "@/types/games-records";

const VALID_CATEGORIES: GameCategory[] = ['action', 'adventure', 'rpg', 'strategy', 'simulation', 'sports', 'racing', 'puzzle', 'horror', 'indie', 'other'];
const VALID_STATUSES: GameStatus[] = ['draft', 'published', 'archived', 'coming_soon'];

// GET - Fetch all games with optional filters or single game by ID
export async function GET(request: Request) {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json(
      { error: "Baza danych niedostępna" },
      { status: 503 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const visibility = searchParams.get('visibility');
    const status = searchParams.get('status');
    const category = searchParams.get('category');
    const featured = searchParams.get('featured');
    const search = searchParams.get('search');

    // If ID is provided, fetch single game
    if (id) {
      const gameId = parseInt(id);
      if (isNaN(gameId)) {
        return NextResponse.json(
          { error: "Nieprawidłowe ID gry" },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from("games")
        .select(`
          *,
          game_screenshots(*),
          game_requirements(*)
        `)
        .eq('id', gameId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return NextResponse.json(
            { error: "Gra nie została znaleziona" },
            { status: 404 }
          );
        }
        // Public GET: the database message stays in the log, not the response.
        return serverError("[API] Games GET error:", error);
      }

      // A published, public game is visible to anyone (the /games/[id]
      // detail page has no login wall). Anything else -- draft, private,
      // unlisted, archived -- still requires a session.
      const isPubliclyVisible = data.visibility === 'public' && data.status === 'published';
      if (!isPubliclyVisible) {
        const auth = await requireAuth();
        if (isAuthError(auth)) return auth;
      }

      return NextResponse.json({
        success: true,
        data: data as GameWithDetails,
      });
    }

    // The public catalog (/games) fetches with
    // visibility=public&status=published, which the query below already
    // scopes to those rows -- no session needed to read those. Any other
    // listing must have a session: checking only `visibility !== 'public'`
    // (as this used to) still let an unauthenticated caller request
    // visibility=public with no status filter (or status=draft) and get
    // back public-visibility games that were never actually published,
    // same class of gap the single-game branch above already guards
    // against with its isPubliclyVisible check.
    if (!(visibility === 'public' && status === 'published')) {
      const auth = await requireAuth();
      if (isAuthError(auth)) return auth;
    }

    // Otherwise fetch all games with filters
    let query = supabase
      .from("games")
      .select(`
        *,
        game_screenshots(*),
        game_requirements(*)
      `);

    // Apply filters with input sanitization
    if (visibility) {
      const validVisibilities = ['public', 'private', 'unlisted'];
      if (validVisibilities.includes(visibility)) {
        query = query.eq('visibility', visibility);
      }
    }
    if (status) {
      if (VALID_STATUSES.includes(status as GameStatus)) {
        query = query.eq('status', status);
      }
    }
    if (category) {
      if (VALID_CATEGORIES.includes(category as GameCategory)) {
        query = query.eq('category', category);
      }
    }
    if (featured === 'true') {
      query = query.eq('featured', true);
    }
    if (search) {
      // Sanitize search input to prevent SQL injection
      const sanitizedSearch = search.replace(/[^\w\s-]/g, '').slice(0, 100);
      if (sanitizedSearch) {
        query = query.or(`title.ilike.%${sanitizedSearch}%,short_description.ilike.%${sanitizedSearch}%,developer.ilike.%${sanitizedSearch}%`);
      }
    }

    // Order by created_at descending by default
    query = query.order('created_at', { ascending: false });

    // Safety ceiling - this had no limit at all, so the catalog list
    // response (including every joined screenshot/requirement row) would
    // grow without bound as more games get added, with nothing capping it.
    // Well above the current catalog size, so no visible behavior change
    // today.
    query = query.limit(200);

    const { data, error } = await query;

    if (error) {
      // Public GET: the database message stays in the log, not the response.
      return serverError("[API] Games GET error:", error);
    }

    return NextResponse.json({
      success: true,
      data: data as GameWithDetails[],
    });
  } catch (error) {
    console.error("[API] Games GET unexpected error:", error);
    return NextResponse.json(
      { error: "Wewnętrzny błąd serwera" },
      { status: 500 }
    );
  }
}

// POST - Create new game
export async function POST(request: Request) {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json(
      { error: "Baza danych niedostępna" },
      { status: 503 }
    );
  }

  // SECURITY: Only admins may publish games
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const adminCheck = requireAdmin(auth);
  if (adminCheck) return adminCheck;
  const serviceClient = createServiceClient();

  try {
    const body: Partial<Game> = await request.json();

    // Validate required fields with sanitization
    if (!body.title || typeof body.title !== 'string' || body.title.trim().length === 0) {
      return NextResponse.json(
        { error: "Tytuł jest wymagany" },
        { status: 400 }
      );
    }

    // Sanitize title
    body.title = body.title.trim().slice(0, 200);

    // Validate and sanitize other string fields
    if (body.short_description) {
      body.short_description = body.short_description.trim().slice(0, 500);
    }
    if (body.developer) {
      body.developer = body.developer.trim().slice(0, 100);
    }
    if (body.publisher) {
      body.publisher = body.publisher.trim().slice(0, 100);
    }

    // Validate category
    if (body.category && !VALID_CATEGORIES.includes(body.category)) {
      return NextResponse.json(
        { error: "Nieprawidłowa kategoria" },
        { status: 400 }
      );
    }

    // Validate status
    if (body.status && !VALID_STATUSES.includes(body.status)) {
      return NextResponse.json(
        { error: "Nieprawidłowy status" },
        { status: 400 }
      );
    }

    // Validate visibility
    const validVisibilities = ['public', 'private', 'unlisted'];
    if (body.visibility && !validVisibilities.includes(body.visibility)) {
      return NextResponse.json(
        { error: "Nieprawidłowa widoczność" },
        { status: 400 }
      );
    }

    const { data, error } = await serviceClient
      .from("games")
      .insert({
        title: body.title,
        short_description: body.short_description,
        full_description: body.full_description,
        version: body.version,
        developer: body.developer,
        publisher: body.publisher,
        release_date: body.release_date,
        category: body.category || 'indie',
        genres: body.genres,
        tags: body.tags,
        thumbnail_url: body.thumbnail_url,
        banner_url: body.banner_url,
        download_url: body.download_url,
        steam_url: body.steam_url,
        itch_url: body.itch_url,
        epic_url: body.epic_url,
        changelog: body.changelog,
        status: body.status || 'draft',
        visibility: body.visibility || 'private',
        featured: body.featured || false,
      })
      .select()
      .single();

    if (error) {
      console.error("[API] Games POST error:", error);
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    try {
      await syncGamePage(serviceClient, data as GameRow);
    } catch (pageError) {
      // Without this, saving again would add the same game twice.
      await serviceClient.from("games").delete().eq("id", data.id);
      throw pageError;
    }

    return NextResponse.json({
      success: true,
      data: data as Game,
      message: "Gra została utworzona",
    });
  } catch (error) {
    console.error("[API] Games POST unexpected error:", error);
    return NextResponse.json(
      { error: "Wewnętrzny błąd serwera" },
      { status: 500 }
    );
  }
}

// PUT - Update game
export async function PUT(request: Request) {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json(
      { error: "Baza danych niedostępna" },
      { status: 503 }
    );
  }

  // SECURITY: Only admins may edit games
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const adminCheck = requireAdmin(auth);
  if (adminCheck) return adminCheck;
  const serviceClient = createServiceClient();

  try {
    const body: Partial<Game> & { id: number } = await request.json();

    if (!body.id) {
      return NextResponse.json(
        { error: "ID gry jest wymagane" },
        { status: 400 }
      );
    }

    // Validate category/status (mirrors POST's validation)
    if (body.category && !VALID_CATEGORIES.includes(body.category)) {
      return NextResponse.json(
        { error: "Nieprawidłowa kategoria" },
        { status: 400 }
      );
    }
    if (body.status && !VALID_STATUSES.includes(body.status)) {
      return NextResponse.json(
        { error: "Nieprawidłowy status" },
        { status: 400 }
      );
    }

    const { data, error } = await serviceClient
      .from("games")
      .update({
        title: body.title,
        short_description: body.short_description,
        full_description: body.full_description,
        version: body.version,
        developer: body.developer,
        publisher: body.publisher,
        release_date: body.release_date,
        category: body.category,
        genres: body.genres,
        tags: body.tags,
        thumbnail_url: body.thumbnail_url,
        banner_url: body.banner_url,
        download_url: body.download_url,
        steam_url: body.steam_url,
        itch_url: body.itch_url,
        epic_url: body.epic_url,
        changelog: body.changelog,
        status: body.status,
        visibility: body.visibility,
        featured: body.featured,
      })
      .eq('id', body.id)
      .select()
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: "Gra nie została znaleziona" },
          { status: 404 }
        );
      }
      console.error("[API] Games PUT error:", error);
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    try {
      await syncGamePage(serviceClient, data as GameRow);
    } catch (pageError) {
      console.error("[API] Games PUT page sync error:", pageError);
      return NextResponse.json(
        { error: "Gra zapisana, ale jej strona nie. Zapisz jeszcze raz." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: data as Game,
      message: "Gra została zaktualizowana",
    });
  } catch (error) {
    console.error("[API] Games PUT unexpected error:", error);
    return NextResponse.json(
      { error: "Wewnętrzny błąd serwera" },
      { status: 500 }
    );
  }
}

// DELETE - Delete game
export async function DELETE(request: Request) {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json(
      { error: "Baza danych niedostępna" },
      { status: 503 }
    );
  }

  // SECURITY: Only admins may delete games
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const adminCheck = requireAdmin(auth);
  if (adminCheck) return adminCheck;
  const serviceClient = createServiceClient();

  try {
    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get('id'));

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { error: "ID gry jest wymagane" },
        { status: 400 }
      );
    }

    if ((await deleteGame(serviceClient, id)) === "missing") {
      return NextResponse.json(
        { error: "Gra nie została znaleziona" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Gra została usunięta",
    });
  } catch (error) {
    console.error("[API] Games DELETE unexpected error:", error);
    return NextResponse.json(
      { error: "Wewnętrzny błąd serwera" },
      { status: 500 }
    );
  }
}
