import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Scene } from "@/components/Scene";
import { Button } from "@/components/ui/button";
import { discordInviteWorks } from "@/lib/discord-invite";
import { DEFAULT_LOCALE, isLocale, withLocale } from "@/lib/i18n";
import { DISCORD_URL } from "@/lib/links";
import { messages } from "@/locales";

export const metadata: Metadata = { title: "Discord", robots: { index: false } };

// Every "join us on Discord" button leads here, and from here to Discord. When
// the invite is no longer valid, people get another way to reach the studio
// instead of Discord's error page.
export default async function DiscordPage({ params }: { params: Promise<{ lang: string }> }) {
  await connection();
  if (await discordInviteWorks()) redirect(DISCORD_URL);

  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const t = messages[lang];
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center px-6 py-6 text-center">
      <Scene name="voice" eager className="mb-6 w-full max-w-md" />
      <h1 className="headline mb-4 text-4xl md:text-5xl">{t.discordPage.title}</h1>
      <p className="mb-8 max-w-xl text-lg text-muted-foreground">{t.discordPage.lead}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild size="lg">
          <Link href={withLocale("/contact", lang)}>{t.discordPage.contact}</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={withLocale("/community", lang)}>{t.nav.community}</Link>
        </Button>
      </div>
    </section>
  );
}
