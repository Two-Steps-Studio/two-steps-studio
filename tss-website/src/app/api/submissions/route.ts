import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getSanitizedClientIp } from "@/lib/api-rate-limit";
import { getProfileId } from "@/lib/profile-id";
import { submissionSchema } from "@/lib/submission-schema";
import { createClient, createServiceClient } from "@/lib/supabase-server";

// The Współpraca form (add-submissions.sql). Guests may send too, so the
// write goes through the service role here, after a per-IP limit; the
// database adds a per-address limit of its own. A signed-in sender is
// linked by their account, never by anything in the request body.
export async function POST(req: NextRequest) {
  const ip = getSanitizedClientIp(req);
  if (!checkRateLimit(`submissions:${ip}`, "submissions").allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const parsed = submissionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { website: _honeypot, ...fields } = parsed.data;

  const session = await createClient();
  const { data: auth } = await session.auth.getUser();

  const { error } = await createServiceClient()
    .from("submissions")
    .insert({ ...fields, profile_id: auth.user ? getProfileId(auth.user) : null });
  if (error) {
    if (error.code === "54000") return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    console.error("[submissions] insert failed:", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
