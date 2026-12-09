import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { messages } from "@/locales";

// Where the confirmation and unsubscribe links land.
export const generateMetadata = pageMetadata("newsletter", "/newsletter", { robots: { index: false } });

const STATUSES = ["confirmed", "unsubscribed", "invalid", "error"] as const;

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
};

export default async function NewsletterPage({ params, searchParams }: Props) {
  const raw = (await params).lang;
  const t = messages[isLocale(raw) ? raw : DEFAULT_LOCALE];
  const given = (await searchParams).status;
  const status = STATUSES.find((s) => s === given) ?? "invalid";
  return (
    <section className="glass mx-auto my-10 flex max-w-2xl flex-col items-center gap-6 rounded-[var(--radius-card)] px-6 py-12 text-center">
      <h1 className="text-4xl md:text-5xl">{t.meta.newsletter.title}</h1>
      <p role="status" className="text-lg text-[var(--text-muted)]">{t.newsletterPage[status]}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">{t.newsletterPage.home}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/journal">{t.newsletterPage.journal}</Link>
        </Button>
      </div>
    </section>
  );
}
