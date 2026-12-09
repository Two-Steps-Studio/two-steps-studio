import { NextRequest, NextResponse } from "next/server";
import { isAuthError, requireAdmin, requireAuth } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { JOURNAL_COLUMNS, type JournalEntry } from "@/lib/journal";
import { buildNewsletterMail } from "@/lib/newsletter-mail";
import { isResendConfigured, sendEmailBatch } from "@/lib/resend";
import { getSiteUrl } from "@/lib/site-url";
import { serverError } from "@/lib/api-response";

// Admin sends a published Journal entry to every newsletter subscriber
// (kenic's choice: a button, not an automatic send). Nothing records what
// was sent, so the page asks before sending.

async function admin(): Promise<NextResponse | null> {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  return requireAdmin(auth);
}

const published = (db: ReturnType<typeof createServiceClient>) =>
  db.from("news").select(JOURNAL_COLUMNS).not("published_at", "is", null).lte("published_at", new Date().toISOString());

/** Every subscriber address; PostgREST returns at most 1000 rows a request. */
async function subscribers(db: ReturnType<typeof createServiceClient>): Promise<string[]> {
  const all: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("newsletter_subs").select("email").order("email").range(from, from + 999);
    if (error) throw error;
    all.push(...(data ?? []).map((r) => r.email as string));
    if (!data || data.length < 1000) return all;
  }
}

export async function GET() {
  const denied = await admin();
  if (denied) return denied;
  try {
    const db = createServiceClient();
    const [{ data: entries, error }, { count, error: countError }] = await Promise.all([
      published(db).order("published_at", { ascending: false }).limit(15),
      db.from("newsletter_subs").select("email", { count: "exact", head: true }),
    ]);
    if (error) throw error;
    if (countError) throw countError;
    const list = ((entries ?? []) as unknown as JournalEntry[]).map(({ id, slug, title, published_at }) => ({ id, slug, title, published_at }));
    return NextResponse.json({ subscribers: count ?? 0, entries: list, mailReady: isResendConfigured });
  } catch (error) {
    return serverError("[admin/newsletter] list", error);
  }
}

export async function POST(req: NextRequest) {
  const denied = await admin();
  if (denied) return denied;
  if (!isResendConfigured) return NextResponse.json({ error: "Resend nie jest skonfigurowany" }, { status: 503 });
  const body = await req.json().catch(() => null);
  const entryId = Number(body?.entryId);
  if (!Number.isInteger(entryId)) return NextResponse.json({ error: "Brak wpisu" }, { status: 400 });

  let sent = 0;
  try {
    const db = createServiceClient();
    const { data: entry, error } = await published(db).eq("id", entryId).maybeSingle();
    if (error) throw error;
    if (!entry) return NextResponse.json({ error: "Nie ma takiego opublikowanego wpisu" }, { status: 404 });
    const emails = await subscribers(db);
    const origin = getSiteUrl(req);
    for (let i = 0; i < emails.length; i += 100) {
      sent += await sendEmailBatch(emails.slice(i, i + 100).map((e) => buildNewsletterMail(entry as unknown as JournalEntry, e, origin)));
    }
    return NextResponse.json({ sent });
  } catch (error) {
    // Part may already be out: say how much, so a retry isn't blind.
    console.error("[admin/newsletter] send failed after", sent, error);
    return NextResponse.json({ error: "Wysyłka przerwana", sent }, { status: 502 });
  }
}
