"use client";

import { useLanguage } from "@/hooks/use-translation";
import { LegalDocument } from "@/components/legal/LegalDocument";

export default function TermsOfServicePage() {
  const { t } = useLanguage();
  const page = t.termsPage;
  return (
    <LegalDocument
      title={page.title}
      lastUpdated={page.lastUpdated}
      draftNote={page.draftNote}
      sections={page.sections}
    />
  );
}
