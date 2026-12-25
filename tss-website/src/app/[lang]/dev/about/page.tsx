"use client"

import {Card, CardContent, CardHeader, CardTitle} from "@/components/ui/card";
import { useLanguage } from "@/hooks/use-translation";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";

export default function AboutPage() {
    const { t } = useLanguage();
    return (
        <div className="container mx-auto max-w-7xl">
            <SectionHero island="dev" islandName={t.islandPage.dev.title} title={t.devAbout.title} className="mb-10" />

            <IslandSubnav island="dev" label={t.islandPage.sections} items={[
              { name: t.devAbout.navRecruitment, href: "/recruitment" },
            ]} />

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
                        <p className="text-[var(--text-muted)] text-lg leading-relaxed">
                            {t.devAbout.howWeWorkP1}
                        </p>
                        <p className="text-[var(--text-muted)] text-lg leading-relaxed">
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
                        <p className="text-2xl font-black text-dev-ink">
                            {t.devAbout.approachTagline}
                        </p>
                        <p className="text-[var(--text-muted)] text-lg leading-relaxed">
                            {t.devAbout.approachP1}
                        </p>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}