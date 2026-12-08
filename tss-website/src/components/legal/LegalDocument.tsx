export interface LegalSection {
  title: string;
  p?: string[];
  items?: string[];
  after?: string[];
}

// Renders a policy page (privacy, terms) from the section list in the
// locale files, so the text can change without touching markup.
export function LegalDocument({
  title,
  lastUpdated,
  draftNote,
  sections,
}: {
  title: string;
  lastUpdated: string;
  draftNote?: string;
  sections: LegalSection[];
}) {
  return (
    <article className="mx-auto max-w-3xl px-6 py-12 text-left leading-relaxed">
      <h1 className="mb-3 text-4xl font-bold text-balance text-[var(--text)]">{title}</h1>
      <p className="mb-2 text-[var(--text-muted)]">{lastUpdated}</p>
      {draftNote && <p className="mb-10 text-sm text-[var(--text-muted)]">{draftNote}</p>}

      {sections.map((section) => (
        <section key={section.title} className="mb-8">
          <h2 className="mb-3 text-2xl font-semibold text-balance text-[var(--text)]">{section.title}</h2>
          {section.p?.map((text) => (
            <p key={text} className="mt-3 first:mt-0">{text}</p>
          ))}
          {section.items && (
            <ul className="mt-3 list-disc space-y-2 pl-6">
              {section.items.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
          {section.after?.map((text) => (
            <p key={text} className="mt-4">{text}</p>
          ))}
        </section>
      ))}
    </article>
  );
}
