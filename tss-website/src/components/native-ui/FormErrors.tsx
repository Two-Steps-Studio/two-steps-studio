"use client";

import { useEffect, useState } from "react";
import { CircleAlert } from "lucide-react";
import { useLanguage } from "@/hooks/use-translation";
import { messages } from "@/locales";
import { fieldError } from "@/lib/field-error";
import { Bubble } from "./Bubble";

/**
 * A form that can't be sent yet shows its first problem in our own bubble,
 * in the site's language. The checks stay the browser's: required, type,
 * min, minLength... on the fields themselves.
 */
export function FormErrors() {
  const { language } = useLanguage();
  // Not from `t`, which is a new object on every page: the effect would run again.
  const texts = messages[language].nativeUi.field;
  const [error, setError] = useState<{ anchor: Element; text: string } | null>(null);

  useEffect(() => {
    // One submit fires "invalid" for each bad field, in page order: only the
    // first one counts.
    let handled = false;
    const clear = () => setError(null);
    const onInvalid = (e: Event) => {
      const field = e.target as HTMLInputElement;
      e.preventDefault();
      if (handled) return;
      handled = true;
      setTimeout(() => (handled = false));
      field.focus();
      setError({ anchor: field, text: fieldError(field, texts) });
    };
    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", clear);
    document.addEventListener("focusout", clear);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", clear);
      document.removeEventListener("focusout", clear);
    };
  }, [texts]);

  return (
    error?.anchor.isConnected && (
      <Bubble anchor={error.anchor} role="alert" className="flex items-center gap-2 border-destructive/50 py-2 text-sm">
        <CircleAlert className="size-4 shrink-0 text-destructive" aria-hidden />
        {error.text}
      </Bubble>
    )
  );
}
