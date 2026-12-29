"use client";

import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "@/components/locale-link";
import { SplitSection } from "@/components/SplitSection";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { SectionHero } from "@/components/projects/SectionHero";
import { useLanguage } from "@/hooks/use-translation";
import { DISCORD_PATH } from "@/lib/links";

// In the order of devAbout.products in the locales.
const LINKS = ["https://useguidon.com", "/download", "/dev/tools", DISCORD_PATH];

export default function AboutPage() {
  const { t } = useLanguage();
  const c = t.devAbout;
  return (
    <div className="container mx-auto max-w-7xl">
      <SectionHero island="dev" scene="dev-about" islandName={t.islandPage.dev.title} title={c.title} className="mb-10" />
      <IslandSubnav island="dev" className="mb-14" />
      <SplitSection id="dev-build" title={c.whatWeBuildTitle}>
        <ul className="border-t-4 border-dev-art">
          {c.products.map((p, i) => {
            const external = LINKS[i].startsWith("https:");
            const Arrow = external ? ArrowUpRight : ArrowRight;
            return (
              <li key={p.title} className="border-b border-[var(--border-color)]">
                <Link
                  href={LINKS[i]}
                  {...(external && { target: "_blank", rel: "noopener noreferrer" })}
                  className="group flex items-center justify-between gap-6 py-6 focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span className="flex flex-col gap-2">
                    <span className="font-display text-2xl md:text-3xl">{p.title}</span>
                    <span className="max-w-2xl text-muted-foreground">{p.text}</span>
                  </span>
                  <Arrow className="size-6 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </SplitSection>
    </div>
  );
}
