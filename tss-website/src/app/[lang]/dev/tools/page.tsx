"use client";

import { Gamepad2, MessageSquare, Music, Palette } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/hooks/use-translation";
import { DiscordTools } from "@/components/dev-tools/DiscordTools";
import { GameTools } from "@/components/dev-tools/GameTools";
import { GraphicsTools } from "@/components/dev-tools/GraphicsTools";
import { MusicTools } from "@/components/dev-tools/MusicTools";
import { useToolsRoute } from "@/components/dev-tools/ToolGroups";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";

// One tile per craft; the open one is filled with the Dev colour.
const triggerClass =
  "h-auto min-w-0 flex-col items-start justify-between gap-6 whitespace-normal rounded-2xl border-2 border-[var(--border-color)] bg-[var(--card-bg)] p-4 text-left text-base font-bold leading-tight text-[var(--text)] hover:border-[var(--text)] data-[state=active]:border-dev-art data-[state=active]:bg-dev-art data-[state=active]:text-on-accent dark:text-[var(--text)] dark:data-[state=active]:border-dev-art dark:data-[state=active]:bg-dev-art dark:data-[state=active]:text-on-accent data-[state=active]:shadow-none md:p-5 md:text-lg [&_svg]:size-7!";

export default function DevToolsPage() {
  const { t } = useLanguage();
  // Tab (and subcategory) come from the URL hash, e.g. /dev/tools#music/rhythm.
  const { tab, setRoute } = useToolsRoute();

  // One tab per craft the community works in (games, music, graphics) plus
  // the Discord community. Generic developer utilities (JSON, Base64, UUID...)
  // were dropped on purpose - every browser/OS already has them. Old hashes
  // such as #dev fall back to the first tab.
  const tabs = [
    { value: "games", label: t.devTools.tabGames, icon: Gamepad2, content: <GameTools /> },
    { value: "music", label: t.devTools.tabMusic, icon: Music, content: <MusicTools /> },
    { value: "graphics", label: t.devTools.tabGraphics, icon: Palette, content: <GraphicsTools /> },
    { value: "discord", label: t.devTools.tabDiscord, icon: MessageSquare, content: <DiscordTools /> },
  ];

  return (
    <div className="container mx-auto max-w-7xl">
      <SectionHero island="dev" scene="tools" islandName={t.islandPage.dev.title} title={t.devTools.title} lead={t.devTools.subtitle} className="mb-10" />
      <IslandSubnav island="dev" className="mb-10" />

      <Tabs value={tabs.some((x) => x.value === tab) ? tab : "games"} onValueChange={(v) => setRoute(v)} className="gap-8 [--color-primary:var(--color-dev)]">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-3 bg-transparent p-0 lg:grid-cols-4">
          {tabs.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className={triggerClass}>
              <Icon /> {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map(({ value, content }) => (
          <TabsContent key={value} value={value}>
            {content}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
