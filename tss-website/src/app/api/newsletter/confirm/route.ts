import { NextRequest, NextResponse } from 'next/server';
import { isLocale } from '@/lib/i18n';
import { normalizeEmail, verifyNewsletterToken } from '@/lib/newsletter-token';
import { createServiceClient } from '@/lib/supabase-server';
import { getSiteUrl } from '@/lib/site-url';

// The link from the confirmation mail: a valid, fresh token saves the
// address. Service client: newsletter_subs is written only here and in
// /unsubscribe, both behind a token, never by the browser.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const raw = q.get('lang');
  const lang = isLocale(raw) ? raw : 'pl';
  const done = (status: 'confirmed' | 'invalid' | 'error') =>
    NextResponse.redirect(`${getSiteUrl(req)}/${lang}/newsletter?status=${status}`, 303);

  const email = normalizeEmail(q.get('e') ?? '');
  const issuedAt = Number(q.get('ts'));
  if (!email || !Number.isFinite(issuedAt) || !verifyNewsletterToken(email, 'confirm', q.get('t') ?? '', issuedAt)) {
    return done('invalid');
  }
  try {
    const { error } = await createServiceClient().from('newsletter_subs').insert([{ email }]);
    // 23505: already on the list - opening the link twice is fine.
    if (error && error.code !== '23505') throw error;
    return done('confirmed');
  } catch (error) {
    console.error('[newsletter] confirm failed:', error);
    return done('error');
  }
}
