import { NextResponse } from "next/server";
import { requireAuth, requireAdmin, isAuthError } from "@/lib/auth-helpers";

// Whether the signed-in account is an admin (ADMIN/OWNER role). Anyone else,
// signed in or not, gets isAdmin: false with 200 so callers need no branch.
export async function GET() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return NextResponse.json({ isAdmin: false });
  return NextResponse.json({ isAdmin: requireAdmin(auth) === null });
}
