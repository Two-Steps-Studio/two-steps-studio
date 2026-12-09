import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, getSanitizedClientIp } from '@/lib/api-rate-limit';
import { serverError } from '@/lib/api-response';
import { isLocale } from '@/lib/i18n';
import { newsletterLinkQuery } from '@/lib/newsletter-token';
import { isResendConfigured, sendNewsletterConfirmEmail, sendNewsletterUnsubscribeEmail } from '@/lib/resend';
import { getSiteUrl } from '@/lib/site-url';

const requestSchema = z.object({
  email: z.string().email('Podaj poprawny adres email').max(254),
  action: z.enum(['subscribe', 'unsubscribe']).optional().default('subscribe'),
  lang: z.string().optional(),
});

// Double opt-in: this route only mails a signed link. The address is saved
// by /api/newsletter/confirm (subscribe) or removed by
// /api/newsletter/unsubscribe, both after the inbox owner clicks it - so
// nobody can sign up or remove an address that isn't theirs.
export async function POST(req: NextRequest) {
  if (!isResendConfigured) {
    return NextResponse.json({ error: 'Newsletter jest wyłączony' }, { status: 503 });
  }

  // Every request sends a real e-mail.
  const rateLimit = checkRateLimit(`newsletter:${getSanitizedClientIp(req)}`, 'newsletter');
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: 'Zbyt wiele żądań. Spróbuj ponownie później.' }, { status: 429 });
  }

  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Podaj poprawny adres email' }, { status: 400 });
  }
  const { email, action } = parsed.data;
  const lang = isLocale(parsed.data.lang) ? parsed.data.lang : 'pl';
  const site = getSiteUrl(req);

  try {
    if (action === 'unsubscribe') {
      const url = `${site}/api/newsletter/unsubscribe?${newsletterLinkQuery(email, 'unsubscribe')}&lang=${lang}`;
      await sendNewsletterUnsubscribeEmail(email, url, lang);
    } else {
      const url = `${site}/api/newsletter/confirm?${newsletterLinkQuery(email, 'confirm', Date.now())}&lang=${lang}`;
      await sendNewsletterConfirmEmail(email, url, lang);
    }
    // Same answer whether or not the address is already on the list.
    return NextResponse.json({ message: 'Check your inbox' }, { status: 202 });
  } catch (error) {
    return serverError('[newsletter]', error);
  }
}
