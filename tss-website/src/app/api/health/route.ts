import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Liveness check for the Docker HEALTHCHECK and uptime monitors. Touches
// nothing external on purpose: it answers "is the Node server up".
export function GET() {
  return NextResponse.json({ ok: true });
}
