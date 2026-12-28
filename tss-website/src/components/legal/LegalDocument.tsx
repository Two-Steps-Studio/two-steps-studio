import { PageHeader } from "@/components/PageHeader";
import { cn } from "@/lib/utils";

export interface LegalSection {
  title: string;
  p?: string[];
  items?: (string | { text: string; items: string[] })[];
  after?: string[];
}

// Renders a policy page (privacy, terms, regulations) from the section list
// in the locale files, so the text can change without touching markup: the
// sections listed on the left (on top on a phone), the text beside them.
export function LegalDocument({
  title,
  lastUpdated,
  contents,
  sections,
  numbered = false,
}: {
  title: string;
  lastUpdated: string;
  /** Name of the list of sections. */
  contents: string;
  sections: LegalSection[];
  /** Points are referred to by number. */
  numbered?: boolean;
}) {
  const List = numbered ? "ol" : "ul";
  return (
    <article className="mx-auto flex w-full max-w-5xl flex-col gap-10">
      <PageHeader title={title} lead={lastUpdated} sprite="plain" />

      <div className="grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
        <nav aria-label={contents} className="self-start lg:sticky lg:top-24">
          <h2 className="mb-3 text-sm font-semibold">{contents}</h2>
          <ol className="flex flex-col text-sm">
            {sections.map((section, i) => (
              <li key={section.title}>
                <a href={`#s${i + 1}`} className="block py-1.5 leading-snug text-muted-foreground hover:text-[var(--text)] hover:underline">
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="flex max-w-[42rem] flex-col gap-10 text-pretty leading-relaxed">
          {sections.map((section, i) => (
            <section key={section.title} id={`s${i + 1}`} className="flex scroll-mt-24 flex-col gap-3">
              <h2 className="text-xl md:text-2xl">{section.title}</h2>
              {section.p?.map((text) => <p key={text}>{text}</p>)}
              {section.items && (
                <List className={cn("space-y-2 pl-6 marker:text-muted-foreground", numbered ? "list-decimal" : "list-disc")}>
                  {section.items.map((item) =>
                    typeof item === "string" ? (
                      <li key={item}>{item}</li>
                    ) : (
                      <li key={item.text}>
                        {item.text}
                        <ul className="mt-2 list-disc space-y-1 pl-5">
                          {item.items.map((text) => <li key={text}>{text}</li>)}
                        </ul>
                      </li>
                    )
                  )}
                </List>
              )}
              {section.after?.map((text) => <p key={text}>{text}</p>)}
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}
