import { NextRequest, NextResponse } from 'next/server';
import { isLocale } from '@/lib/i18n';
import { normalizeEmail, verifyNewsletterToken } from '@/lib/newsletter-token';
import { createServiceClient } from '@/lib/supabase-server';
import { getSiteUrl } from '@/lib/site-url';

// Case-insensitive exact match (older rows keep the case they were typed
// in): % and _ escaped, so an address can never match someone else's.
const likeExact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

async function unsubscribe(req: NextRequest): Promise<'unsubscribed' | 'invalid' | 'error'> {
  const q = req.nextUrl.searchParams;
  const email = normalizeEmail(q.get('e') ?? '');
  if (!email || !verifyNewsletterToken(email, 'unsubscribe', q.get('t') ?? '')) return 'invalid';
  try {
    const { error } = await createServiceClient().from('newsletter_subs').delete().ilike('email', likeExact(email));
    if (error) throw error;
    return 'unsubscribed';
  } catch (error) {
    console.error('[newsletter] unsubscribe failed:', error);
    return 'error';
  }
}

// Link in the mail (and in every newsletter): leaves at once, no login.
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('lang');
  const lang = isLocale(raw) ? raw : 'pl';
  const status = await unsubscribe(req);
  return NextResponse.redirect(`${getSiteUrl(req)}/${lang}/newsletter?status=${status}`, 303);
}

// RFC 8058 one-click unsubscribe (List-Unsubscribe-Post), sent by mail apps.
export async function POST(req: NextRequest) {
  const status = await unsubscribe(req);
  return NextResponse.json({ status }, { status: status === 'unsubscribed' ? 200 : status === 'invalid' ? 400 : 500 });
}
