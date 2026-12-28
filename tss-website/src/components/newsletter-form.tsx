"use client";

import { FormPrivacyNote } from "@/components/legal/FormPrivacyNote";
import { useState } from "react";
import { m, AnimatePresence } from "framer-motion";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "./ui/button";
import { useLanguage } from "@/hooks/use-translation";

export function NewsletterForm() {
  const { t, language } = useLanguage();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("loading");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, lang: language }),
      });

      if (res.ok) {
        setStatus("success");
        setEmail("");
      } else {
        setStatus("error");
        // The API answers in Polish; show the visitor's language instead.
        setMessage(
          res.status === 400 ? t.home.newsletterInvalidEmail
          : res.status === 429 ? t.home.newsletterTooMany
          : t.home.somethingWrong
        );
      }
    } catch (err) {
      setStatus("error");
      setMessage(t.home.connectionError);
    }
  };

  return (
    <div className="w-full max-w-xl">
      <form onSubmit={handleSubmit}>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t.home.emailPlaceholder}
            aria-label={t.home.emailPlaceholder}
            required
            disabled={status === "success"}
            className="h-12 w-full min-w-0 shrink-0 rounded-xl border border-[var(--border-color)] bg-[var(--bg)] px-4 text-base outline-none transition-colors placeholder:text-muted-foreground focus:border-ocean-ink focus:ring-[3px] focus:ring-ring/50 sm:w-auto sm:flex-1"
          />
          <Button type="submit" size="lg" disabled={status === "loading" || status === "success"}>
            {status === "loading" ? <Loader2 className="animate-spin" aria-label={t.home.subscribe} /> : t.home.subscribe}
          </Button>
        </div>
        <div className="mt-2"><FormPrivacyNote kind="newsletter" /></div>
      </form>

      <AnimatePresence>
        {status === "success" && (
          <m.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-4 text-ocean-ink font-semibold flex items-center gap-2"
          >
            <CheckCircle2 size={16} />
            {t.home.subscribeSuccess}
          </m.p>
        )}
        {status === "error" && (
          <m.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-4 text-games-ink font-semibold flex items-center gap-2"
          >
            <AlertCircle size={16} />
            {message}
          </m.p>
        )}
      </AnimatePresence>
    </div>
  );
}
