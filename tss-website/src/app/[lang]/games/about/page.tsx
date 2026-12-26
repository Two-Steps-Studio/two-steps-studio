"use client";

import Link from "@/components/locale-link";
import {Card, CardContent, CardHeader, CardTitle} from "@/components/ui/card";
import { useLanguage } from "@/hooks/use-translation";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";

export default function Page() {
    const { t } = useLanguage();
    return (
        <>
            <div className="container mx-auto max-w-7xl">
                <SectionHero island="games" islandName={t.islandPage.games.title} title={t.gamesAbout.title} className="mb-10" />
                <IslandSubnav island="games" className="mb-10" />
            </div>

            <div className="container mx-auto px-6 max-w-7xl">
                            {/* Main Content */}
            <div className="space-y-8">
                {/* Nasze gry */}
                <Card className="border-[var(--color-games)]/20 bg-[var(--color-games)]/5">
                    <CardHeader>
                        <CardTitle className="text-3xl md:text-4xl font-bold text-[var(--text)]">
                            {t.gamesAbout.ourGamesTitle}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-[var(--text-muted)] text-lg leading-relaxed">
                            {t.gamesAbout.ourGamesDesc}
                        </p>
                    </CardContent>
                </Card>

                {/* Od prototypu do gry */}
                <div>
                    <h2 className="text-3xl md:text-4xl font-bold text-[var(--text)] mb-6">
                        {t.gamesAbout.prototypeTitle}
                    </h2>
                    <p className="text-[var(--text-muted)] max-w-3xl text-lg leading-relaxed">
                        {t.gamesAbout.prototypeP1}
                    </p>
                    <p className="text-[var(--text-muted)] max-w-3xl text-lg leading-relaxed mt-4">
                        {t.gamesAbout.prototypeP2}
                    </p>
                </div>

                {/* Co jest dla nas ważne */}
                <div>
                    <h2 className="text-3xl md:text-4xl font-bold text-[var(--text)] mb-6">
                        {t.gamesAbout.importantTitle}
                    </h2>
                    <div className="space-y-6">
                        <div className="rounded-2xl border border-[var(--color-games)]/20 bg-[var(--color-games)]/5 p-6">
                            <h3 className="text-xl font-bold text-[var(--text)] mb-3">{t.gamesAbout.gameplayFirstTitle}</h3>
                            <p className="text-[var(--text-muted)] leading-relaxed">
                                {t.gamesAbout.gameplayFirstDesc}
                            </p>
                        </div>
                        <div className="rounded-2xl border border-[var(--color-games)]/20 bg-[var(--color-games)]/5 p-6">
                            <h3 className="text-xl font-bold text-[var(--text)] mb-3">{t.gamesAbout.experimentingTitle}</h3>
                            <p className="text-[var(--text-muted)] leading-relaxed">
                                {t.gamesAbout.experimentingDesc}
                            </p>
                        </div>
                        <div className="rounded-2xl border border-[var(--color-games)]/20 bg-[var(--color-games)]/5 p-6">
                            <h3 className="text-xl font-bold text-[var(--text)] mb-3">{t.gamesAbout.growthTitle}</h3>
                            <p className="text-[var(--text-muted)] leading-relaxed">
                                {t.gamesAbout.growthDesc}
                            </p>
                        </div>
                    </div>
                </div>

                {/* CTA */}
                <div className="text-center pt-8">
                    <Link
                        href="/games"
                        className="inline-flex items-center gap-3 px-8 py-4 bg-[var(--color-games)] hover:bg-[var(--color-games)]/80 text-white font-bold rounded-2xl transition-all text-lg"
                    >
                        {t.gamesAbout.ctaButton}
                    </Link>
                    <p className="text-[var(--text-muted)] mt-4">
                        {t.gamesAbout.ctaDesc}
                    </p>
                </div>
            </div>
            </div>
        </>
    );
}