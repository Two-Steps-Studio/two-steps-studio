"use client";

import { SplitSection } from "@/components/SplitSection";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { SectionHero } from "@/components/projects/SectionHero";
import { useLanguage } from "@/hooks/use-translation";

export default function AboutPage() {
  const { t } = useLanguage();
  const c = t.devAbout;
  const text = "flex max-w-2xl flex-col gap-4 text-lg leading-relaxed";
  return (
    <div className="container mx-auto max-w-7xl">
      <SectionHero island="dev" islandName={t.islandPage.dev.title} title={c.title} className="mb-10" />
      <IslandSubnav island="dev" className="mb-14" />
      <div className="flex flex-col gap-16 md:gap-24">
        <SplitSection id="dev-build" title={c.whatWeBuildTitle}>
          <div className={text}>
            <p>{c.whatWeBuildP1}</p>
            <p>{c.whatWeBuildP2}</p>
          </div>
        </SplitSection>
        <SplitSection id="dev-work" title={c.howWeWorkTitle}>
          <div className={text}>
            <p>{c.howWeWorkP1}</p>
            <p>{c.howWeWorkP2}</p>
          </div>
        </SplitSection>
      </div>
    </div>
  );
}
