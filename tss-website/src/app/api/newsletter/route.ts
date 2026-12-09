import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { checkRateLimit, getSanitizedClientIp } from '@/lib/api-rate-limit';
import { z } from 'zod';
import { serverError } from "@/lib/api-response";

const requestSchema = z.object({
  email: z.string().email('Podaj poprawny adres email'),
  // `action` used to be inferred from `email === 'unsubscribe'`, which the
  // email() validation above always rejected first ('unsubscribe' isn't a
  // valid email) - the whole unsubscribe branch was unreachable dead code,
  // so no request could ever actually remove a subscription.
  action: z.enum(['subscribe', 'unsubscribe']).optional().default('subscribe'),
});

export async function POST(req: NextRequest) {
  // Check if Supabase is configured
  if (!isSupabaseConfigured || !supabase) {
    return NextResponse.json({
      error: 'Newsletter subscription is disabled - contact administrator'
    }, { status: 503 });
  }

  // Unsubscribe takes just an email with no token proving the requester
  // owns it (nothing sends newsletters yet to embed one in, so there's no
  // link to attach a token to) - rate limit per IP as a cheap mitigation
  // against someone mass-unsubscribing addresses they don't own.
  const ip = getSanitizedClientIp(req);
  const rateLimit = checkRateLimit(`newsletter:${ip}`, 'newsletter');
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: 'Zbyt wiele żądań. Spróbuj ponownie później.' }, { status: 429 });
  }

  // A malformed address is the visitor's mistake (400), not a server error.
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Podaj poprawny adres email' }, { status: 400 });
  }
  const { email, action } = parsed.data;

  try {

    if (action === 'unsubscribe') {
      const { error: unsubsError } = await supabase
        .from('newsletter_subs')
        .delete()
        .eq('email', email);

      if (unsubsError) {
        console.error('Unsubscribe error:', unsubsError);
      }

      return NextResponse.json({
        message: 'Unsubscribed successfully'
      }, { status: 200 });
    }

    const { data, error } = await supabase
      .from('newsletter_subs')
      .insert([{ email }]);

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ message: 'Already subscribed' }, { status: 200 });
      }
      return serverError("[newsletter]", error);
    }

    return NextResponse.json({ message: 'Subscribed successfully' }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
