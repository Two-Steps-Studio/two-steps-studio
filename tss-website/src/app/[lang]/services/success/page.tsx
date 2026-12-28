import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createServiceClient } from "@/lib/supabase-server";
import { SuccessMessage } from "./SuccessMessage";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Stripe sends the buyer here. The thank-you is only for an order that exists. */
export default async function ServiceSuccessPage({ searchParams }: { searchParams: Promise<{ session_id?: string | string[] }> }) {
  const { session_id: sessionId } = await searchParams;
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) notFound();
  // Service role: the id is known only to Stripe and the buyer, who may have
  // been signed out by the time they come back.
  const { data, error } = await createServiceClient()
    .from("service_orders")
    .select("id")
    .eq("stripe_session_id", sessionId)
    .maybeSingle();
  // A database that does not answer must not tell a buyer the order is missing.
  if (!data && !error) notFound();
  return <SuccessMessage />;
}
