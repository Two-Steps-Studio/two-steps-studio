"use client";

import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/hooks/use-translation";
import { artSrc } from "@/lib/art";

// Shown for notFound() and for any address under /pl or /en that has no
// page (see [...missing]/page.tsx), inside the normal layout.
export default function NotFound() {
  const { t } = useLanguage();
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center px-6 py-6 text-center">
      {/* Metadata exports don't reach a not-found boundary; React hoists this into <head>. */}
      <title>{`${t.notFound.title} - Two Steps Studio`}</title>
      {/* The picture has "404" painted in it. */}
      <img src={artSrc("not-found-404")} alt="404" width={1200} height={800} className="art-outline scene-float mb-6 h-auto w-full max-w-lg" />
      <h1 className="headline mb-4 text-4xl md:text-5xl">{t.notFound.title}</h1>
      <p className="mx-auto mb-8 max-w-xl text-lg text-[var(--text-muted)]">{t.notFound.lead}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild size="lg">
          <Link href="/">{t.notFound.home}</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/journal">{t.notFound.journal}</Link>
        </Button>
      </div>
    </section>
  );
}
