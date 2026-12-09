"use client";

import { FormPrivacyNote } from "@/components/legal/FormPrivacyNote";
import { useState } from "react";
import { useRouter } from "@/lib/locale-navigation";
import { useLanguage } from "@/hooks/use-translation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Send, Mail, Phone, MapPin, CheckCircle } from "lucide-react";

interface Message {
  id: string;
  email: string;
  subject: string;
  message: string;
  status: "sent" | "failed";
  timestamp: string;
}

export default function ContactPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [subject, setSubject] = useState(t.contact.defaultSubject);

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
      toast.success(t.contact.successTitle, {
        description: t.contact.successDesc,
      });

      // Czyść formularz po sukcesie
      setEmail("");
      setMessage("");
      setSubject(t.contact.defaultSubject);

      // Wróć po 3 sekundach
      setTimeout(() => {
        router.push("/");
      }, 3000);
    } catch (err) {
      toast.error(t.contact.errorTitle, {
        description: err instanceof Error ? err.message : t.contact.errorDesc,
      });
      setSent(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto p-6 md:mt-6 max-w-6xl">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Contact Info */}
        <div className="space-y-6">
          <div>
            <h1 className="title-pop text-4xl md:text-6xl text-[var(--text)] mb-4">
              {t.contact.title}
            </h1>
            <p className="text-xl text-[var(--text-muted)]">
              {t.contact.subtitle}
            </p>
          </div>

          <Card className="glass rounded-[2rem] p-6 border border-[var(--border-color)]">
            <div className="space-y-4">
              <div className="flex items-start gap-4">
                <Mail className="w-6 h-6 text-ocean-ink flex-shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-bold text-[var(--text)] mb-1">{t.contact.emailLabel}</h3>
                  <p className="break-all text-[var(--text-muted)]">
                    <a href="mailto:two.steps.studio.contact@gmail.com" className="hover:text-[var(--text)]">two.steps.studio.contact@gmail.com</a>
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <Card className="glass rounded-[2rem] p-6 border border-[var(--color-general)]/20">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--text)]">{t.contact.responseTimeLabel}</span>
                <Badge className="bg-green-500/15 text-green-800 border-green-600/30 dark:text-green-300">
                  {t.contact.responseTimeValue}
                </Badge>
              </div>
            </div>
          </Card>
        </div>

        {/* Contact Form */}
        <Card className="glass rounded-[2rem] p-2 md:p-8 h-fit">
          <CardHeader className="pb-4">
            <CardTitle className="text-2xl">{t.contact.formTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {sent && (
              <div className="bg-green-500/10 border border-green-500/20 rounded-2xl p-4 text-center">
                <CheckCircle className="w-12 h-12 mx-auto text-green-400 mb-2" />
                <p className="text-green-400 font-bold">{t.contact.successTitle}</p>
                <p className="text-green-300 text-sm">{t.contact.successDesc}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="contact-email" className="block text-sm font-medium mb-2">{t.contact.emailLabel}</label>
                <Input
                  id="contact-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.auth.emailPlaceholder}
                  className="bg-[var(--surface)] border-[var(--border-color)]"
                  required
                />
              </div>

              <div>
                <label htmlFor="contact-subject" className="block text-sm font-medium mb-2">{t.contact.subjectLabel}</label>
                <Input
                  id="contact-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={t.contact.subjectPlaceholder}
                  className="bg-[var(--surface)] border-[var(--border-color)]"
                  required
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-sm font-medium mb-2">{t.contact.messageLabel}</label>
                <Textarea
                  id="contact-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t.contact.messagePlaceholder}
                  className="bg-[var(--surface)] border-[var(--border-color)] min-h-[150px] resize-none"
                  required
                />
              </div>

              <Button
                type="submit"
                disabled={loading || sent}
                className="w-full bg-[var(--color-general)] hover:bg-[var(--color-general)]/80 text-white font-bold h-12 rounded-2xl flex items-center justify-center gap-2"
              >
                {loading ? t.contact.sending : sent ? (
                  <>
                    <CheckCircle className="w-5 h-5" />
                    {t.contact.sent}
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    {t.contact.send}
                  </>
                )}
              </Button>
              <FormPrivacyNote />
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
