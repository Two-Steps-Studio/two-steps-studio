import type { ReactNode } from "react";
import { SectionTitle } from "@/components/doodles/SectionTitle";

/** A page section with its title (and a link) on the left and the content on
 *  the right: one entry looks as finished as ten. */
export function SplitSection({ id, title, lead, action, children }: { id: string; title: string; lead?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-14">
      <div className="flex flex-col items-start gap-5 self-start lg:sticky lg:top-28">
        <SectionTitle id={id} subtitle={lead}>{title}</SectionTitle>
        {action}
      </div>
      {children}
    </section>
  );
}
