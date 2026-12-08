"use client";

import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { Cloud, GrassLine, MiniSprite } from "@/components/doodles/Doodles";
import { useLanguage } from "@/hooks/use-translation";

// A page that threw (server or client) - shown inside the normal layout,
// in the same island card as the 404.
export default function PageError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { t } = useLanguage();
  return (
    <section className="relative mx-auto my-10 max-w-3xl overflow-hidden rounded-[2.5rem] border-2 border-[var(--text)] bg-games-bg px-6 pb-24 pt-14 text-center md:pt-20">
      <Cloud className="absolute left-8 top-8 hidden h-10 w-20 text-games-art md:block" />
      <h1 className="title-pop mb-4 text-4xl md:text-5xl">{t.pageError.title}</h1>
      <p className="mx-auto mb-8 max-w-xl text-lg text-[var(--text-muted)]">{t.pageError.lead}</p>
      <div className="relative z-10 flex flex-wrap justify-center gap-3">
        <Button size="lg" onClick={() => retry()}>{t.pageError.retry}</Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/">{t.pageError.home}</Link>
        </Button>
      </div>
      <MiniSprite look="games" className="absolute bottom-3 left-[18%] h-14 w-14" />
      <GrassLine className="absolute inset-x-0 bottom-0 h-7 w-full text-films-art" />
    </section>
  );
}
