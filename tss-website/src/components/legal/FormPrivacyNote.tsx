"use client";

import Link from "@/components/locale-link";
import { useLanguage } from "@/hooks/use-translation";

// One-line information clause under forms that send personal data
// (GDPR art. 13): what happens to the data, with a link to the policy.
export function FormPrivacyNote({ kind = "form" }: { kind?: "form" | "newsletter" }) {
  const { t } = useLanguage();
  const n = t.formPrivacy;
  return (
    <p className="text-xs text-[var(--text-muted)] text-pretty">
      {kind === "newsletter" ? n.newsletter : n.form}{" "}
      <Link href="/privacy" className="underline underline-offset-2 hover:text-[var(--text)]">
        {n.link}
      </Link>
    </p>
  );
}
