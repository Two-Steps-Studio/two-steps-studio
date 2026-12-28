"use client";

import { SplitSection } from "@/components/SplitSection";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { SectionHero } from "@/components/projects/SectionHero";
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
      <SectionHero island="games" scene="games-about" islandName={t.islandPage.games.title} title={c.title} className="mb-10" />
      <IslandSubnav island="games" className="mb-14" />
      <div className="flex flex-col gap-16 md:gap-24">
        <SplitSection id="games-prototype" title={c.prototypeTitle}>
          <p className="max-w-2xl text-xl leading-relaxed md:text-2xl">{c.prototypeText}</p>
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
      </div>
    </div>
  );
}
