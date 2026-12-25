import { Suspense } from "react";
import { connection } from "next/server";
import { getBeats, type Beat } from "@/lib/beats";
import { sharedCache } from "@/lib/shared-cache";
import BeatsPageClient from "./BeatsPageClient";

// See games/page.tsx for why this moved from a client useEffect(fetch())
// to a server-side fetch passed down as props. Wrapped in Suspense because
// BeatsPageClient reads useSearchParams() (for the Stripe success/canceled
// redirect toast), which Next.js requires a Suspense boundary for.
export default async function BeatyPage() {
  // Rendered per request: the build has no service role key, so a prerendered
  // copy showed an empty shop after every deploy.
  await connection();
  let initialBeats: Beat[] = [];
  try {
    initialBeats = await sharedCache("beats", 5 * 60_000, getBeats);
  } catch (error) {
    console.error("Błąd pobierania beatów:", error);
  }

  return (
    <Suspense>
      <BeatsPageClient initialBeats={initialBeats} />
    </Suspense>
  );
}
