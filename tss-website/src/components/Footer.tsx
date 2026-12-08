"use client";

import { useLanguage } from "@/hooks/use-translation";
import packageJson from "../../package.json";
import Link from "@/components/locale-link";
import { Cloud, GrassLine, MiniSprite } from "@/components/doodles/Doodles";

export function Footer() {
    const { t } = useLanguage();

    return (
        <footer className="mt-6 w-full px-4 pb-6">
            {/* The city's ground runs along the bottom of every page, and
                someone is always on their way somewhere. */}
            <div className="relative mb-6 h-24 overflow-hidden rounded-t-[2rem] bg-[linear-gradient(180deg,transparent,var(--films-bg))] text-[var(--text)]" aria-hidden="true">
                <Cloud className="absolute left-[8%] top-2 h-8 w-16 text-ocean-art" />
                <Cloud className="absolute right-[18%] top-4 h-6 w-12 text-records-art" />
                <MiniSprite look="studio" className="absolute bottom-1 left-[22%] h-12 w-12" />
                <div className="footer-stroll absolute bottom-1 h-12 w-12">
                    <MiniSprite look="games" walk className="h-12 w-12" />
                </div>
                <MiniSprite look="records" className="absolute bottom-1 right-[10%] h-11 w-11 -scale-x-100" />
                <GrassLine className="absolute inset-x-0 bottom-0 h-7 w-full text-films-art" />
            </div>
            <div className="w-full mx-auto flex flex-col sm:flex-row justify-center items-center gap-3 sm:gap-4">

                <div className="order-2 sm:order-1">
                    <Link
                    href="/terms"
                    className="text-[var(--text-muted)] text-sm font-medium tracking-wide hover:text-general transition-colors duration-200"
                    >
                    {t.termsPage.title}
                </Link>
            </div>

            <div className="hidden sm:block w-px h-3.5 bg-[var(--surface-hover)] order-2" />

            <div className="text-center order-1 sm:order-3">
                <p className="text-xs text-[var(--text-muted)] font-medium">
                    © Two Steps Studio 2026 — Create. Build. Inspire.
                </p>
                <p className="text-[0.625rem] text-[var(--text-muted)] font-medium mt-0.5 tracking-widest uppercase">
                    v{packageJson.version}
                </p>
            </div>

            <div className="hidden sm:block w-px h-3.5 bg-[var(--surface-hover)] order-4" />

            <div className="order-3 sm:order-5">
                <Link
                href="/privacy"
                className="text-[var(--text-muted)] text-sm font-medium tracking-wide hover:text-general transition-colors duration-200"
                >
                {t.privacyPage.title}
            </Link>
        </div>
</div>
</footer>
);
}