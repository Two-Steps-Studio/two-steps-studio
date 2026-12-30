"use client";

import { CopyEmail } from "@/components/CopyEmail";
import { PageHeader } from "@/components/PageHeader";
import { FormPrivacyNote } from "@/components/legal/FormPrivacyNote";
import { useState } from "react";
import { useLanguage } from "@/hooks/use-translation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import Link from "@/components/locale-link";
import { CONTACT_EMAIL, DISCORD_PATH } from "@/lib/links";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export default function ContactPage() {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [subject, setSubject] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, subject, message }),
      });
      // The API answers in Polish only; pick the message by status so /en
      // gets English.
      if (!res.ok) {
        throw new Error(res.status === 429 ? t.contact.rateLimited : res.status === 400 ? t.contact.invalid : t.contact.errorDesc);
      }

      setSent(true);
    } catch (err) {
      toast.error(t.contact.errorTitle, {
        description: err instanceof Error ? err.message : t.contact.errorDesc,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10">
      <PageHeader title={t.contact.title} scene="contact" />
      <div className="grid gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-16">
        <dl className="flex flex-col divide-y divide-[var(--border-color)] self-start [&>div]:py-4 [&>div:first-child]:pt-0">
          <div>
            <dt className="text-sm text-muted-foreground">{t.contact.emailLabel}</dt>
            <dd className="mt-1 flex flex-col items-start gap-1">
              <CopyEmail email={CONTACT_EMAIL} className="font-semibold" />
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-sm text-muted-foreground hover:underline">{t.contact.openMailApp}</a>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Discord</dt>
            <dd className="mt-1 font-semibold">
              <Link href={DISCORD_PATH} prefetch={false} target="_blank" className="hover:underline">{t.discover.discordCta}</Link>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{t.contact.responseTimeLabel}</dt>
            <dd className="mt-1 font-semibold">{t.contact.responseTimeValue}</dd>
          </div>
        </dl>

        {sent ? (
          <div role="status" className="glass flex flex-col gap-1 self-start rounded-[var(--radius-card)] p-6 md:p-8">
            <h2 className="text-2xl">{t.contact.successTitle}</h2>
            <p className="text-muted-foreground">{t.contact.successDesc}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="glass flex flex-col gap-5 rounded-[var(--radius-card)] p-5 md:p-8">
            <h2 className="text-2xl">{t.contact.formTitle}</h2>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="contact-email">{t.contact.emailLabel}</Label>
                <Input id="contact-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.auth.emailPlaceholder} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="contact-subject">{t.contact.subjectLabel}</Label>
                <Input id="contact-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t.contact.subjectPlaceholder} required />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="contact-message">{t.contact.messageLabel}</Label>
              <Textarea id="contact-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t.contact.messagePlaceholder} className="min-h-40" required />
            </div>
            <Button type="submit" size="lg" disabled={loading} className="self-start">
              {loading ? t.contact.sending : t.contact.send}
            </Button>
            <FormPrivacyNote />
          </form>
        )}
      </div>
    </div>
  );
}
