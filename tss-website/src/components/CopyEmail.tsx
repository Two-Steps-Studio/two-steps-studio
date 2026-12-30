"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";

/**
 * An e-mail address that a click copies. A mailto: link alone does nothing
 * useful on a computer without a mail program: Windows hands it to the
 * browser, which opens an empty tab.
 */
export function CopyEmail({ email, className }: { email: string; className?: string }) {
  const { t } = useLanguage();
  const [name, domain] = email.split("@");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      toast.success(t.contact.emailCopied, { description: email });
    } catch {
      toast.error(t.contact.emailCopyFailed, { description: email });
    }
  };

  return (
    <button type="button" onClick={copy} title={t.contact.copyEmail} className={cn("group cursor-pointer px-0 text-left select-text break-words hover:underline", className)}>
      {name}<wbr />@{domain}
      <Copy aria-hidden className="ml-1.5 inline size-3.5 align-[-0.1em] text-muted-foreground group-hover:text-foreground" />
      <span className="sr-only"> - {t.contact.copyEmail}</span>
    </button>
  );
}
