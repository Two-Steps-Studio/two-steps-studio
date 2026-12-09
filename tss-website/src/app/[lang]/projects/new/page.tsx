import type { Metadata } from "next";
import { loginHref } from "@/lib/safe-next";
import Link from "next/link";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { getViewerId } from "@/lib/community-data";
import { hasGithubRepoColumn } from "@/lib/projects-data";
import { EMPTY_PROJECT_FORM } from "@/components/projects/project-form-values";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";

type Props = { params: Promise<{ lang: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = langOf((await params).lang);
  return { title: `${messages[lang].projectForm.newTitle} - Two Steps Studio`, robots: { index: false } };
}

export default async function NewProjectPage({ params }: Props) {
  const lang = langOf((await params).lang);
  const t = messages[lang].projectForm;
  const [viewerId, githubField] = await Promise.all([getViewerId(), hasGithubRepoColumn()]);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pt-4 md:pt-8">
      <header className="flex flex-col gap-3">
        <h1 className="text-4xl tracking-tight md:text-6xl">{t.newTitle}</h1>
        <p className="text-muted-foreground">{t.newLead}</p>
      </header>
      {viewerId ? (
        <ProjectForm initial={githubField ? { ...EMPTY_PROJECT_FORM, github_repo: "" } : undefined} />
      ) : (
        <Link href={withLocale(loginHref(withLocale("/projects/new", lang)), lang)} className="glass rounded-[var(--radius-card)] p-6 font-semibold hover:underline">
          {t.signIn}
        </Link>
      )}
    </div>
  );
}
