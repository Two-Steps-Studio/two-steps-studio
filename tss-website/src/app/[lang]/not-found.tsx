"use client";

import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { Cloud, GrassLine, MiniSprite } from "@/components/doodles/Doodles";
import { useLanguage } from "@/hooks/use-translation";

// Shown for notFound() and for any address under /pl or /en that has no
// page (see [...missing]/page.tsx), inside the normal layout.
export default function NotFound() {
  const { t } = useLanguage();
  return (
    <section className="relative mx-auto my-10 max-w-3xl overflow-hidden rounded-[2.5rem] border-2 border-[var(--text)] bg-ocean-bg px-6 pb-24 pt-14 text-center md:pt-20">
      {/* Metadata exports don't reach a not-found boundary; React hoists this into <head>. */}
      <title>{`${t.notFound.title} - Two Steps Studio`}</title>
      <Cloud className="absolute left-8 top-8 h-10 w-20 text-ocean-art" />
      <Cloud className="absolute right-10 top-20 hidden h-8 w-16 text-records-art md:block" />
      <p className="mb-2 font-display text-7xl tabular-nums text-ocean-ink md:text-8xl">404</p>
      <h1 className="title-pop mb-4 text-4xl md:text-5xl">{t.notFound.title}</h1>
      <p className="mx-auto mb-8 max-w-xl text-lg text-[var(--text-muted)]">{t.notFound.lead}</p>
      <div className="relative z-10 flex flex-wrap justify-center gap-3">
        <Button asChild size="lg">
          <Link href="/">{t.notFound.home}</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/journal">{t.notFound.journal}</Link>
        </Button>
      </div>
      <MiniSprite look="plain" walk className="absolute bottom-3 left-[15%] h-16 w-16" />
      <MiniSprite look="games" className="absolute bottom-3 right-[18%] h-14 w-14" />
      <GrassLine className="absolute inset-x-0 bottom-0 h-7 w-full text-films-art" />
    </section>
  );
}
