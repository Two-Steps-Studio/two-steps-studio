import { PageHeader } from "@/components/PageHeader";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SubmissionForm } from "@/components/collaborate/SubmissionForm";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";

type Props = { params: Promise<{ lang: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = langOf((await params).lang);
  const t = messages[lang].collaborate;
  return {
    title: `${t.title} - Two Steps Studio`,
    description: t.metaDescription,
    alternates: {
      canonical: withLocale("/collaborate", lang),
      languages: { pl: "/pl/collaborate", en: "/en/collaborate", "x-default": "/en/collaborate" },
    },
  };
}

export default async function CollaboratePage({ params }: Props) {
  const lang = langOf((await params).lang);
  const t = messages[lang].collaborate;
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      <PageHeader title={t.title} lead={t.lead} scene="collaborate" />

      <SubmissionForm />

      {/* Joining the team has its own form. */}
      <section className="flex flex-col gap-x-8 gap-y-3 border-t border-[var(--border-color)] pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg">{t.join.title}</h2>
          <p className="text-muted-foreground">{t.join.text}</p>
        </div>
        <Button asChild variant="outline" className="h-11 shrink-0 self-start px-5 sm:self-auto">
          <Link href={withLocale("/recruitment", lang)}>
            {t.join.cta}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </section>
    </div>
  );
}
