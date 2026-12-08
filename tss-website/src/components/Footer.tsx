"use client";

import { useLanguage } from "@/hooks/use-translation";
import packageJson from "../../package.json";
import Link from "@/components/locale-link";

export function Footer() {
    const { t } = useLanguage();

    return (
        <footer className="py-6 px-4 border-t border-[var(--border-color)] mt-6 w-full">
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