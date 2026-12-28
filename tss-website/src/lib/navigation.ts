import type { LucideIcon } from "lucide-react";
import { Building2, Compass, Gamepad2, Music2, Code, Clapperboard, Handshake, Newspaper, Users } from "lucide-react";
import type { LocaleMessages } from "@/locales";

export type Island = "studio" | "games" | "records" | "films" | "dev";

export type NavItem = {
  href: string;
  /** Key in the `nav` translations. */
  labelKey: "discover" | "studio" | "games" | "records" | "films" | "dev" | "community" | "journal" | "collaborate";
  icon: LucideIcon;
  island?: Island;
};

// One source for the sidebar and the mobile bar. The menu follows what a
// visitor came to do (decision 2026-12-08): Discover first, then the
// islands (each a sub-site of its section), then Community and the
// Journal, then Collaborate.
export const MAIN_NAV: NavItem[] = [
  { href: "/", labelKey: "discover", icon: Compass },
];

export const ISLAND_NAV: NavItem[] = [
  { href: "/studio", labelKey: "studio", icon: Building2, island: "studio" },
  { href: "/games", labelKey: "games", icon: Gamepad2, island: "games" },
  { href: "/records", labelKey: "records", icon: Music2, island: "records" },
  { href: "/films", labelKey: "films", icon: Clapperboard, island: "films" },
  { href: "/dev", labelKey: "dev", icon: Code, island: "dev" },
];

export type IslandSection = { href: string; label: (t: LocaleMessages) => string };

// The pages inside each island. One list for the sidebar, the mobile
// "Islands" menu, the island's hero and the pills on the pages themselves:
// a new page added here shows up in all of them.
export const ISLAND_SECTIONS: Record<Island, IslandSection[]> = {
  studio: [],
  games: [
    { href: "/games/library", label: (t) => t.gamesPage.navLibrary },
    { href: "/games/about", label: (t) => t.gamesShopPage.navAbout },
  ],
  records: [
    { href: "/records/music", label: (t) => t.recordsPage.navMusic },
    { href: "/records/podcasts", label: (t) => t.recordsPage.navPodcasts },
    { href: "/records/beats", label: (t) => t.recordsPage.navBeats },
    { href: "/records/plugins", label: (t) => t.recordsPage.navPlugins },
  ],
  films: [],
  dev: [
    { href: "/dev/tools", label: (t) => t.devPage.navTools },
    // /dev/services is hidden for now (kenic, 2026-12-09); the page and its
    // code stay for later.
    { href: "/recruitment", label: (t) => t.devPage.navRecruitment },
    { href: "/dev/about", label: (t) => t.devPage.navAbout },
  ],
};

export const SECONDARY_NAV: NavItem[] = [
  { href: "/community", labelKey: "community", icon: Users },
  { href: "/journal", labelKey: "journal", icon: Newspaper },
  { href: "/collaborate", labelKey: "collaborate", icon: Handshake },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Tailwind classes for an island's active nav item / chip. */
export const ISLAND_CLASSES: Record<Island, { dot: string; active: string; poster: string }> = {
  studio: { dot: "bg-ocean-art", active: "bg-ocean-bg text-ocean-ink", poster: "bg-ocean-art text-on-accent" },
  games: { dot: "bg-games-art", active: "bg-games-bg text-games-ink", poster: "bg-games-art text-white" },
  records: { dot: "bg-records-art", active: "bg-records-bg text-records-ink", poster: "bg-records-art text-on-accent" },
  films: { dot: "bg-films-art", active: "bg-films-bg text-films-ink", poster: "bg-films-art text-on-accent" },
  dev: { dot: "bg-dev-art", active: "bg-dev-bg text-dev-ink", poster: "bg-dev-art text-on-accent" },
};
