import { createClient } from "@/lib/supabase-server";
import { HomeClient } from "@/components/home-client";
import { DiscoverHero } from "@/components/discover-hero";
import type { Metadata } from "next";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return {
    alternates: {
      canonical: `/${isLocale(lang) ? lang : DEFAULT_LOCALE}`,
      languages: { pl: "/pl", en: "/en", "x-default": "/pl" },
    },
  };
}

// See games/page.tsx for why the homepage's news section moved from a
// client useEffect(fetch()) to a server-side fetch passed down as props -
// same published_at gate and limit api/news/route.ts's GET already used.
export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  let initialNews: any[] = [];
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("news")
      .select("id, slug, title, content, image_url, category, published_at")
      .not("published_at", "is", null)
      .lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false })
      .limit(10);
    initialNews = data || [];
  } catch (error) {
    console.error("Błąd pobierania newsów:", error);
  }

  return (
    <>
      <DiscoverHero lang={isLocale(lang) ? lang : DEFAULT_LOCALE} />
      <HomeClient initialNews={initialNews} />
    </>
  );
}
