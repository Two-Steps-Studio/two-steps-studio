import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createServiceClient } from "@/lib/supabase-server";
import { getSiteUrl } from "@/lib/site-url";
import { checkRateLimit, getSanitizedClientIp } from "@/lib/api-rate-limit";

// Stripe requires a configured instance
if (!process.env.STRIPE_SECRET_KEY) {
  // Stripe is not configured - this route will fail gracefully in the catch block
}

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: "2025-10-29.clover",
    })
  : null;

export async function POST(req: NextRequest) {
  // Check if Stripe is configured
  if (!stripe) {
    console.log('[Stripe] Checkout disabled - Stripe not configured');
    return NextResponse.json(
      { error: "Płatności Stripe nie są skonfigurowane" },
      { status: 503 }
    );
  }

  // Open to guests, and each call creates a real Stripe session.
  const rateLimit = checkRateLimit(`checkout:${getSanitizedClientIp(req)}`, "checkout");
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Zbyt wiele prób. Spróbuj ponownie za kilka minut." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfter || 60) } }
    );
  }

  try {
    const { beatId, tier } = await req.json();

    if (typeof beatId !== "string" || typeof tier !== "string" || !beatId || !tier) {
      return NextResponse.json(
        { error: "Brak wymaganych danych" },
        { status: 400 }
      );
    }

    // SECURITY: never trust the client's price or title. Both come from the
    // database; beats with no real beat_packages row (sample/demo/legacy
    // records beats) have nothing real to sell and are rejected. Service
    // client because beats has no anon-read policy (same as getBeats), and
    // this is a read of one public catalog row.
    const supabase = createServiceClient();
    const { data: pkg, error: pkgError } = await supabase
      .from("beat_packages")
      .select("price, beat:beats(title, status)")
      .eq("beat_id", beatId)
      .eq("tier", tier)
      .single();

    const beat = (pkg?.beat ?? null) as { title: string; status: string } | null;
    if (pkgError || !pkg || !beat) {
      return NextResponse.json(
        { error: "Nieprawidłowy beat lub licencja" },
        { status: 400 }
      );
    }
    // Someone already bought the exclusive licence: no further sales.
    if (beat.status === "sold") {
      return NextResponse.json(
        { error: "Ten beat został już sprzedany na wyłączność", code: "sold" },
        { status: 409 }
      );
    }

    const price = parseFloat(pkg.price);
    const siteUrl = getSiteUrl(req);

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card", "blik"],
      line_items: [
        {
          price_data: {
            currency: "pln",
            product_data: {
              name: `Beat: ${beat.title}`,
              description: `Licencja ${tier.toUpperCase()}`,
              metadata: {
                beat_id: beatId,
                tier: tier,
              },
            },
            unit_amount: Math.round(price * 100), // Cena w groszach
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${siteUrl}/records/beats?success=true`,
      cancel_url: `${siteUrl}/records/beats?canceled=true`,
      metadata: {
        beat_id: beatId,
        tier: tier,
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Stripe checkout error:", error);
    return NextResponse.json(
      { error: "Błąd tworzenia sesji płatności" },
      { status: 500 }
    );
  }
}
