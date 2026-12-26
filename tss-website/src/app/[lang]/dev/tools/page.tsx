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

// Explicit colors (the dev accent) rather than the generic shadcn tokens.
// On phones the list is a 2-column grid, so labels may wrap inside their cell.
const triggerClass =
  "min-w-0 flex-none whitespace-normal rounded-xl px-4 py-2 text-center text-[var(--text-muted)] data-[state=active]:bg-[var(--color-dev)]/15 data-[state=active]:text-[var(--text)] data-[state=active]:shadow-none sm:whitespace-nowrap";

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
      <SectionHero island="dev" islandName={t.islandPage.dev.title} title={t.devTools.title} lead={t.devTools.subtitle} className="mb-10" />
      <IslandSubnav island="dev" className="mb-10" />

      <Tabs value={tabs.some((x) => x.value === tab) ? tab : "games"} onValueChange={(v) => setRoute(v)} className="gap-6">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-2xl border border-[var(--border-color)] bg-[var(--surface)] p-1 sm:flex sm:w-fit sm:flex-wrap">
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
