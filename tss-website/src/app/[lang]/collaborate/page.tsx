import type { Metadata } from "next";
import Link from "next/link";
import { Handshake, Lightbulb, Briefcase, UserPlus } from "lucide-react";
import { SubmissionForm } from "@/components/collaborate/SubmissionForm";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { SUBMISSION_KINDS } from "@/lib/submissions";
import { messages } from "@/locales";

type Props = { params: Promise<{ lang: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);
const ICONS = { collaboration: Handshake, idea: Lightbulb, business: Briefcase } as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = langOf((await params).lang);
  const t = messages[lang].collaborate;
  return {
    title: `${t.title} - Two Steps Studio`,
    description: t.lead,
    alternates: {
      canonical: withLocale("/collaborate", lang),
      languages: { pl: "/pl/collaborate", en: "/en/collaborate", "x-default": "/pl/collaborate" },
    },
  };
}

export default async function CollaboratePage({ params }: Props) {
  const lang = langOf((await params).lang);
  const t = messages[lang].collaborate;
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      <header className="flex flex-col gap-3 pt-4 md:pt-8">
        <h1 className="break-words text-4xl sm:text-5xl tracking-tight md:text-7xl">{t.title}</h1>
        <p className="max-w-2xl text-base text-muted-foreground md:text-lg">{t.lead}</p>
      </header>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SUBMISSION_KINDS.map((k) => {
          const Icon = ICONS[k];
          return (
            <li key={k} className="glass flex flex-col gap-2 rounded-[var(--radius-card)] p-5">
              <Icon className="size-6 text-ocean-ink" aria-hidden />
              <h2 className="text-lg">{t.kinds[k].title}</h2>
              <p className="text-sm text-muted-foreground">{t.kinds[k].text}</p>
            </li>
          );
        })}
        <li className="glass flex flex-col gap-2 rounded-[var(--radius-card)] p-5">
          <UserPlus className="size-6 text-ocean-ink" aria-hidden />
          <h2 className="text-lg">{t.join.title}</h2>
          <p className="text-sm text-muted-foreground">{t.join.text}</p>
          <Link href={withLocale("/recruitment", lang)} className="mt-auto text-sm font-semibold text-ocean-ink hover:underline">
            {t.join.cta} →
          </Link>
        </li>
      </ul>

      <SubmissionForm />
    </div>
  );
}
