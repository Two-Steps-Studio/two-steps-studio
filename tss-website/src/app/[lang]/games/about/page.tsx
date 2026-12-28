"use client";

import Link from "@/components/locale-link";
import { SplitSection } from "@/components/SplitSection";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { SectionHero } from "@/components/projects/SectionHero";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/hooks/use-translation";

export default function Page() {
  const { t } = useLanguage();
  const c = t.gamesAbout;
  const values = [
    { title: c.gameplayFirstTitle, text: c.gameplayFirstDesc },
    { title: c.experimentingTitle, text: c.experimentingDesc },
    { title: c.growthTitle, text: c.growthDesc },
  ];
  return (
    <div className="container mx-auto max-w-7xl">
      <SectionHero island="games" islandName={t.islandPage.games.title} title={c.title} className="mb-10" />
      <IslandSubnav island="games" className="mb-14" />
      <div className="flex flex-col gap-16 md:gap-24">
        <SplitSection id="games-our" title={c.ourGamesTitle}>
          <p className="max-w-2xl text-xl leading-relaxed md:text-2xl">{c.ourGamesDesc}</p>
        </SplitSection>
        <SplitSection id="games-prototype" title={c.prototypeTitle}>
          <div className="flex max-w-2xl flex-col gap-4 text-lg leading-relaxed">
            <p>{c.prototypeP1}</p>
            <p>{c.prototypeP2}</p>
          </div>
        </SplitSection>
        <SplitSection id="games-values" title={c.importantTitle}>
          <ul className="border-t-4 border-games-art">
            {values.map((v) => (
              <li key={v.title} className="flex flex-col gap-2 border-b border-[var(--border-color)] py-6">
                <h3 className="font-display text-2xl font-normal md:text-3xl">{v.title}</h3>
                <p className="max-w-2xl text-muted-foreground">{v.text}</p>
              </li>
            ))}
          </ul>
        </SplitSection>
        <section className="flex flex-col items-start gap-6 rounded-[1.75rem] bg-games-art p-8 text-white md:flex-row md:items-center md:justify-between md:p-12">
          <p className="max-w-xl text-balance text-2xl font-bold leading-tight md:text-3xl">{c.ctaDesc}</p>
          <Button asChild size="lg" className="bg-white text-on-accent hover:bg-white/85">
            <Link href="/games">{c.ctaButton}</Link>
          </Button>
        </section>
      </div>
    </div>
  );
}
