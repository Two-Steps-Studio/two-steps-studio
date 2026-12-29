import { PageHeader } from "@/components/PageHeader";
import { RecruitmentApply } from "@/components/recruitment/RecruitmentApply";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { listOpenRoles } from "@/lib/recruitment-server";
import { messages } from "@/locales";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ role?: string | string[] }> };

export default async function RecruitmentPage({ params, searchParams }: Props) {
  const { lang } = await params;
  const t = messages[isLocale(lang) ? lang : DEFAULT_LOCALE].rekrutacja;
  const [roles, { role }] = await Promise.all([listOpenRoles(), searchParams]);
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-10">
      <PageHeader title={t.title} scene="recruitment" />
      {/* ?role= is the link to one ad (copied in /admin/recruitment). */}
      <RecruitmentApply roles={roles} initialRole={roles.find((r) => r.id === role)?.id ?? null} />
    </div>
  );
}
