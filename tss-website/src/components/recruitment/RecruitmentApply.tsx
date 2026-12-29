"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/hooks/use-translation";
import { pickText } from "@/lib/localized-text";
import { ISLAND_CLASSES } from "@/lib/navigation";
import type { RecruitmentRole } from "@/lib/recruitment";
import { cn } from "@/lib/utils";
import { RecruitmentForm } from "./RecruitmentForm";

/** The open roles and the form: "Apply" on a role picks it in the form. */
export function RecruitmentApply({ roles, initialRole }: { roles: RecruitmentRole[]; initialRole: string | null }) {
  const { t, language } = useLanguage();
  const tr = t.rekrutacja;
  const [roleId, setRoleId] = useState(initialRole);
  const formRef = useRef<HTMLElement>(null);

  const apply = (id: string) => {
    setRoleId(id);
    formRef.current?.scrollIntoView({ block: "start" });
    formRef.current?.focus({ preventScroll: true });
  };

  return (
    <>
      {roles.length > 0 && (
        <section aria-labelledby="roles" className="flex flex-col gap-2">
          <h2 id="roles" className="text-2xl">{tr.rolesTitle}</h2>
          <ul>
            {roles.map((r) => (
              <li key={r.id} className="flex flex-col gap-4 border-b border-[var(--border-color)] py-6 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                    <span aria-hidden className={cn("size-2.5 rounded-full", r.area === "discord" ? "bg-[var(--text-muted)]" : ISLAND_CLASSES[r.area].dot)} />
                    {[tr.areas[r.area], r.project, tr.pay[r.pay]].filter(Boolean).join(" · ")}
                  </p>
                  <h3 className="text-xl">{pickText(r.title_pl, r.title_en, language).value}</h3>
                  <p className="max-w-prose whitespace-pre-line break-words">{pickText(r.description_pl, r.description_en, language).value}</p>
                </div>
                <Button type="button" variant={roleId === r.id ? "default" : "outline"} className="h-11 shrink-0 self-start px-5" aria-label={`${tr.apply}: ${pickText(r.title_pl, r.title_en, language).value}`} onClick={() => apply(r.id)}>
                  {tr.apply}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section ref={formRef} tabIndex={-1} aria-labelledby="apply" className="scroll-mt-28 outline-none">
        <RecruitmentForm roles={roles} roleId={roleId} onRole={setRoleId} />
      </section>
    </>
  );
}
