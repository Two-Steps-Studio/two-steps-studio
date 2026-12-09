"use client";

import { FormPrivacyNote } from "@/components/legal/FormPrivacyNote";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Send, CheckCircle2, AlertCircle } from "lucide-react";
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
    <div className="w-full max-w-xl mx-auto">
      <form onSubmit={handleSubmit} className="relative group">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t.home.emailPlaceholder}
          aria-label={t.home.emailPlaceholder}
          required
          disabled={status === "success"}
          className="w-full h-16 md:h-20 pl-8 pr-8 md:pr-40 rounded-2xl bg-[var(--card-bg)] border-2 border-[var(--text)] text-[var(--text)] placeholder:text-zinc-500 focus:outline-none focus:border-[var(--color-general)] focus:ring-4 focus:ring-[var(--color-general)]/10 transition-all text-lg font-medium backdrop-blur-md"
        />
        <div className="mt-3 h-14 md:absolute md:right-2 md:top-2 md:mt-0 md:h-16">
          <Button
            type="submit"
            disabled={status === "loading" || status === "success"}
            className="h-full w-full md:w-auto px-8 rounded-2xl bg-ocean-ink text-[var(--bg)] hover:bg-[var(--text)] hover:text-[var(--bg)] font-black transition-all disabled:opacity-50 cursor-pointer"
          >
            {status === "loading" ? (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              >
                <Send size={20} />
              </motion.div>
            ) : status === "success" ? (
              <CheckCircle2 size={20} />
            ) : (
              t.home.subscribe
            )}
          </Button>
        </div>
        <div className="mt-2"><FormPrivacyNote kind="newsletter" /></div>
      </form>

      <AnimatePresence>
        {status === "success" && (
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-4 text-ocean-ink font-bold flex items-center justify-center gap-2"
          >
            <CheckCircle2 size={16} />
            {t.home.subscribeSuccess}
          </motion.p>
        )}
        {status === "error" && (
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-4 text-red-400 font-bold flex items-center justify-center gap-2"
          >
            <AlertCircle size={16} />
            {message}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
