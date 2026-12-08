"use client"

import {Card, CardContent, CardHeader, CardTitle} from "@/components/ui/card";
import { useLanguage } from "@/hooks/use-translation";
import { SectionHero } from "@/components/projects/SectionHero";

export default function AboutPage() {
    const { t } = useLanguage();
    return (
        <div className="container mx-auto max-w-7xl">
            <SectionHero island="dev" islandName={t.islandPage.dev.title} title={t.devAbout.title} className="mb-10" />

            {/* Quick Navigation */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
                {[
                    { name: t.devAbout.navDev, href: "/dev" },
                    { name: t.devAbout.navRecruitment, href: "/dev/recruitment" },
                ].map((item, i) => (
                    <a
                        key={i}
                        href={item.href}
                        className="rounded-3xl border border-[var(--color-dev)]/20 bg-[var(--color-dev)]/5 hover:bg-[var(--color-dev)]/10 transition-all p-5 shadow-sm group"
                    >
                        <div className="text-lg font-bold text-black dark:text-white group-hover:text-[var(--color-dev)] transition-colors">
                            {item.name}
                        </div>
                    </a>
                ))}
            </div>

            {/* Main Content */}
            <div className="space-y-8">
                {/* Co tworzymy */}
                <Card className="">
                    <CardHeader>
                        <CardTitle className="text-3xl md:text-4xl font-bold">
                            {t.devAbout.whatWeBuildTitle}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-[var(--text-muted)] text-lg leading-relaxed">
                            {t.devAbout.whatWeBuildP1}
                        </p>
                        <p className="text-[var(--text-muted)] text-lg leading-relaxed">
                            {t.devAbout.whatWeBuildP2}
                        </p>
                    </CardContent>
                </Card>

                {/* Jak pracujemy */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-3xl md:text-4xl font-bold">
                            {t.devAbout.howWeWorkTitle}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <p className=" text-lg leading-relaxed">
                            {t.devAbout.howWeWorkP1}
                        </p>
                        <p className=" text-lg leading-relaxed">
                            {t.devAbout.howWeWorkP2}
                        </p>
                    </CardContent>
                </Card>

                {/* Nasze podejście */}
                <Card className="">
                    <CardHeader>
                        <CardTitle className="text-3xl md:text-4xl font-bold">
                            {t.devAbout.approachTitle}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-2xl font-black text-[var(--color-dev)]">
                            {t.devAbout.approachTagline}
                        </p>
                        <p className=" text-lg leading-relaxed">
                            {t.devAbout.approachP1}
                        </p>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}