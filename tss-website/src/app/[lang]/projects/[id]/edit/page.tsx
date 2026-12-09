import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { formValuesOf } from "@/components/projects/project-form-values";
import { DeleteProject, ProjectMembers } from "@/components/projects/ProjectMembers";
import { getViewerId } from "@/lib/community-data";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { projectPath } from "@/lib/projects";
import { getProjectForEdit, getProjectGithubRepo } from "@/lib/projects-data";
import { messages } from "@/locales";

type Props = { params: Promise<{ lang: string; id: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = langOf((await params).lang);
  return { title: `${messages[lang].projectForm.editTitle} - Two Steps Studio`, robots: { index: false } };
}

export default async function EditProjectPage({ params }: Props) {
  const { lang: raw, id } = await params;
  const lang = langOf(raw);
  const t = messages[lang].projectForm;
  const [data, viewerId, githubRepo] = await Promise.all([
    getProjectForEdit(id),
    getViewerId(),
    getProjectGithubRepo(id),
  ]);
  const me = data?.members.find((m) => m.profile_id === viewerId && m.status === "active");
  // Only active members edit; RLS refuses everyone else anyway.
  if (!data || !viewerId || !me) notFound();
  const { project, members } = data;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pt-4 md:pt-8">
      <Link
        href={withLocale(projectPath(project), lang)}
        className="flex items-center gap-2 self-start text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {project.title_pl}
      </Link>
      <h1 className="text-4xl tracking-tight md:text-6xl">{t.editTitle}</h1>
      <ProjectForm projectId={project.id} initial={formValuesOf(project, githubRepo)} />
      <ProjectMembers projectId={project.id} members={members} viewerId={viewerId} viewerRole={me.role} />
      {me.role === "owner" && <DeleteProject projectId={project.id} />}
    </div>
  );
}
