"use client";

import { useLanguage } from "@/hooks/use-translation";
import { LegalDocument } from "@/components/legal/LegalDocument";

export default function PrivacyPolicyPage() {
  const { t } = useLanguage();
  const page = t.privacyPage;
  return (
    <LegalDocument
      title={page.title}
      lastUpdated={page.lastUpdated}
      contents={t.legal.contents}
      sections={page.sections}
    />
  );
}
