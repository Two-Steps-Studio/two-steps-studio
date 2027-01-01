"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useLanguage } from "@/hooks/use-translation";
import { useIsDesktopApp } from "@/hooks/use-desktop";
import { LanguageSelect } from "@/components/LanguageSelect";
import Link from "@/components/locale-link";
import { Cloud, GrassLine, MiniSprite } from "@/components/doodles/Doodles";
import { DISCORD_PATH, GITHUB_URL, LINKTREE_URL, YOUTUBE_URL } from "@/lib/links";
import { ISLAND_NAV, SECONDARY_NAV } from "@/lib/navigation";

const HELP = [
    { href: "/contact", key: "contact" },
    { href: "/download", key: "download" },
    { href: "/terms", key: "terms" },
    { href: "/privacy", key: "privacy" },
] as const;

const PROFILES = [
    { href: DISCORD_PATH, label: "Discord" },
    { href: YOUTUBE_URL, label: "YouTube" },
    { href: GITHUB_URL, label: "GitHub" },
    { href: LINKTREE_URL, label: "Linktree" },
];

const LINK = "inline-block py-1 pointer-coarse:py-2.5 text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-ocean-ink";

const noopSubscribe = () => () => {};

function Column({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div>
            <h2 className="mb-2 text-sm">{title}</h2>
            <ul>{children}</ul>
        </div>
    );
}

/** `renderedYear`: the year the server made the page, possibly at build time. */
export function Footer({ renderedYear }: { renderedYear: number }) {
    const { t } = useLanguage();
    // Hydrates with the page's own year, then shows the visitor's current one.
    const year = useSyncExternalStore(noopSubscribe, () => new Date().getFullYear(), () => renderedYear);
    // The desktop app does not offer its own download.
    const inApp = useIsDesktopApp();
    const help = inApp ? HELP.filter(({ key }) => key !== "download") : HELP;

    return (
        // Below lg the bottom navigation floats over the last 76px of the page.
        <footer className="mx-auto mt-16 w-full max-w-[1400px] px-4 pb-24 md:px-6 lg:px-8 lg:pb-8">
            {/* The city's ground runs along the bottom of every page, and
                someone is always on their way somewhere. */}
            <div className="relative mb-10 h-24 overflow-hidden text-[var(--text)]" aria-hidden="true">
                <Cloud className="absolute left-[8%] top-2 h-8 w-16 text-ocean-art" />
                <Cloud className="absolute right-[18%] top-4 h-6 w-12 text-records-art" />
                <MiniSprite look="studio" className="absolute bottom-1 left-[22%] h-12 w-12" />
                <div className="footer-stroll absolute bottom-1 h-12 w-12">
                    <MiniSprite look="games" walk className="h-12 w-12" />
                </div>
                <MiniSprite look="records" className="absolute bottom-1 right-[10%] h-11 w-11 -scale-x-100" />
                <GrassLine className="absolute inset-x-0 bottom-0 h-7 w-full text-films-art" />
            </div>
            <div className="grid gap-10 lg:grid-cols-[1.4fr_2fr]">
                <div className="flex flex-col gap-2">
                    <p className="font-display text-3xl leading-none">Two Steps Studio</p>
                    <p className="text-[var(--text-muted)]">Create. Build. Inspire.</p>
                </div>
                <nav aria-label={t.footer.label} className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
                    <Column title={t.footer.islands}>
                        {ISLAND_NAV.map(({ href, labelKey }) => (
                            <li key={href}><Link href={href} className={LINK}>{t.nav[labelKey]}</Link></li>
                        ))}
                    </Column>
                    <Column title={t.footer.studio}>
                        {SECONDARY_NAV.map(({ href, labelKey }) => (
                            <li key={href}><Link href={href} className={LINK}>{t.nav[labelKey]}</Link></li>
                        ))}
                        <li><Link href="/recruitment" className={LINK}>{t.footer.recruitment}</Link></li>
                    </Column>
                    <Column title={t.footer.help}>
                        {help.map(({ href, key }) => (
                            <li key={href}><Link href={href} className={LINK}>{t.footer[key]}</Link></li>
                        ))}
                    </Column>
                    <Column title="Social">
                        {PROFILES.map(({ href, label }) => (
                            <li key={href}><Link href={href} prefetch={false} target="_blank" rel="noopener noreferrer" className={LINK}>{label}</Link></li>
                        ))}
                    </Column>
                </nav>
            </div>
            <div className="mt-10 flex min-h-10 items-center justify-between gap-4 border-t border-[var(--border-color)] pt-4">
                <p className="text-xs font-medium text-[var(--text-muted)]">© Two Steps Studio {year}</p>
                {/* From lg up the header has the language buttons. */}
                <div className="-mr-2.5 lg:hidden"><LanguageSelect /></div>
            </div>
        </footer>
    );
}
