"use client";

import { useLanguage } from "@/hooks/use-translation";
import { useIsDesktopApp } from "@/hooks/use-desktop";
import Link from "@/components/locale-link";
import { Cloud, GrassLine, MiniSprite } from "@/components/doodles/Doodles";

const LINKS = [
    { href: "/contact", key: "contact" },
    { href: "/download", key: "download" },
    { href: "/terms", key: "terms" },
    { href: "/privacy", key: "privacy" },
] as const;

export function Footer() {
    const { t } = useLanguage();
    // The desktop app does not offer its own download.
    const inApp = useIsDesktopApp();
    const links = inApp ? LINKS.filter(({ key }) => key !== "download") : LINKS;

    return (
        // Below lg the bottom navigation floats over the last 76px of the page.
        <footer className="mt-6 w-full px-4 pb-24 lg:pb-6">
            {/* The city's ground runs along the bottom of every page, and
                someone is always on their way somewhere. */}
            <div className="relative mb-6 h-24 overflow-hidden text-[var(--text)]" aria-hidden="true">
                <Cloud className="absolute left-[8%] top-2 h-8 w-16 text-ocean-art" />
                <Cloud className="absolute right-[18%] top-4 h-6 w-12 text-records-art" />
                <MiniSprite look="studio" className="absolute bottom-1 left-[22%] h-12 w-12" />
                <div className="footer-stroll absolute bottom-1 h-12 w-12">
                    <MiniSprite look="games" walk className="h-12 w-12" />
                </div>
                <MiniSprite look="records" className="absolute bottom-1 right-[10%] h-11 w-11 -scale-x-100" />
                <GrassLine className="absolute inset-x-0 bottom-0 h-7 w-full text-films-art" />
            </div>
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center sm:gap-6">
                <nav aria-label={t.footer.label} className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
                    {links.map(({ href, key }) => (
                        <Link
                            key={href}
                            href={href}
                            className="text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-ocean-ink"
                        >
                            {t.footer[key]}
                        </Link>
                    ))}
                </nav>
                <p className="text-xs font-medium text-[var(--text-muted)]">© Two Steps Studio 2026</p>
            </div>
        </footer>
    );
}
