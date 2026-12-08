import Link from "@/components/locale-link";
import { cn } from "@/lib/utils";
import { ISLAND_THEME } from "./island-theme";
import type { Island } from "@/lib/projects";

// The other sections of an island (e.g. Muzyka / Podcasty / Beaty on
// Records), as the same pills the island hero uses.
export function IslandSubnav({ island, label, items }: { island: Island; label: string; items: { name: string; href: string }[] }) {
  return (
    <nav aria-label={label} className={cn("mb-10 flex flex-wrap gap-2", ISLAND_THEME[island].accent)}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="inline-flex items-center rounded-full border-2 border-[var(--text)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold shadow-[3px_3px_0_var(--accent)] transition-transform hover:-translate-y-0.5"
        >
          {item.name}
        </Link>
      ))}
    </nav>
  );
}
