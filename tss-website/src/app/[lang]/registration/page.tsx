"use client";

import { useState } from "react";
import { useSearchParams } from "@/lib/locale-navigation";
import Link from "@/components/locale-link";
import { useLanguage } from "@/hooks/use-translation";
import { loginHref } from "@/lib/safe-next";
import registerUser from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageSelect } from "@/components/LanguageSelect";
import { toast } from "sonner";
import { Loader2, MailCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card";

export default function RegisterPage() {
  const { t, language } = useLanguage();
  const searchParams = useSearchParams();
  const ref = searchParams.get("ref") || undefined;
  const next = searchParams.get("next");
  const login = next ? loginHref(next) : "/login";
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    termsAccepted: false,
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (!formData.termsAccepted) {
      toast.error(t.registrationExtra.termsRequiredTitle, {
        description: t.registrationExtra.termsRequiredDesc,
      });
      return;
    }

    setLoading(true);

    try {
      // 1. Register user via server action
      const result = await registerUser({ ...formData, language, ref });

      if (result.error) {
        const errors = t.auth.registerErrors;
        toast.error(t.auth.registerError, {
          // Supabase Auth's own messages (e.g. a weak password) come without a code.
          description: "code" in result && result.code ? errors[result.code] : result.error,
        });
        setLoading(false);
        return;
      }

      // 2. The account now requires email confirmation before it can log
      // in (see registration/actions.ts) - no more auto sign-in here, since
      // Supabase would just reject it with "Email not confirmed" anyway.
      // The message stays on the page: as a toast over the login form it
      // was gone before people learned they had to open their mail.
      setSentTo(formData.email);
      // The panel is shorter than the form: on a phone its heading would end
      // up above the screen.
      window.scrollTo(0, 0);
    } catch (err) {
      toast.error(t.registrationExtra.unexpectedError);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (sentTo) {
    return (
      <div className="flex min-h-[calc(100vh-200px)] w-full items-center justify-center p-4">
        <div role="status" className="glass flex w-full max-w-md flex-col items-center gap-4 rounded-[var(--radius-card)] p-8 text-center">
          <MailCheck className="size-12 text-ocean-ink" aria-hidden="true" />
          <h1 className="text-3xl">{t.auth.checkInboxTitle}</h1>
          <p className="break-words">{t.auth.checkInboxDesc.replace("{email}", sentTo)}</p>
          <p className="text-sm text-muted-foreground">{t.auth.checkInboxHint}</p>
          <Button asChild size="lg">
            <Link href={login}>{t.auth.loginLink}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-200px)] w-full items-center justify-center p-4">
      <Card className="w-full max-w-md border-black/10 dark:border-white/10 glass backdrop-blur-xl rounded-2xl shadow-2xl overflow-hidden relative">
        <CardHeader className="space-y-1 relative z-10 text-center">
          <h1 className="title-pop font-display text-4xl font-normal leading-none">
            {t.auth.registerTitle}
          </h1>
          <CardDescription className="text-[var(--text-muted)]">
            {t.auth.registerSubtitle}
          </CardDescription>
        </CardHeader>
        <CardContent className="relative z-10">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fullName" className="text-zinc-600 dark:text-zinc-300 ml-1">{t.auth.fullName}</Label>
              <Input
                id="fullName"
                name="fullName"
                autoComplete="nickname"
                minLength={2}
                type="text"
                placeholder={t.auth.fullNamePlaceholder}
                required
                value={formData.fullName}
                onChange={handleChange}
                className="rounded-2xl border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 text-[var(--text)] placeholder:text-zinc-500 focus:border-[var(--color-general)] focus:ring-[var(--color-general)]/20 transition-all duration-300 h-12"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email" className="text-zinc-600 dark:text-zinc-300 ml-1">{t.auth.email}</Label>
              <Input
                id="email"
                name="email"
                autoComplete="email"
                type="email"
                placeholder={t.auth.emailPlaceholder}
                required
                value={formData.email}
                onChange={handleChange}
                className="rounded-2xl border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 text-[var(--text)] placeholder:text-zinc-500 focus:border-[var(--color-general)] focus:ring-[var(--color-general)]/20 transition-all duration-300 h-12"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-zinc-600 dark:text-zinc-300 ml-1">{t.auth.password}</Label>
              <Input
                id="password"
                name="password"
                autoComplete="new-password"
                minLength={8}
                aria-describedby="password-hint"
                type="password"
                placeholder={t.auth.passwordPlaceholder}
                required
                value={formData.password}
                onChange={handleChange}
                className="rounded-2xl border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 text-[var(--text)] placeholder:text-zinc-500 focus:border-[var(--color-general)] focus:ring-[var(--color-general)]/20 transition-all duration-300 h-12"
              />
            </div>
            <p id="password-hint" className="-mt-2 ml-1 text-xs text-muted-foreground">{t.auth.passwordHint}</p>
            <div className="space-y-2">
              <Label className="text-zinc-600 dark:text-zinc-300 ml-1">{t.settings.language}</Label>
              <LanguageSelect />
            </div>
            <div className="flex items-start gap-2 py-2">
              <input
                id="terms"
                type="checkbox"
                checked={formData.termsAccepted}
                onChange={(e) => setFormData({ ...formData, termsAccepted: e.target.checked })}
                className="mt-1 h-4 w-4 rounded border-zinc-400 text-ocean-ink focus:ring-[var(--color-general)]"
              />
              {/* Plain label: the ui Label is a flex row, which spread the words
                  and links of this sentence apart on phones. */}
              <label htmlFor="terms" className="text-sm text-[var(--text-muted)] leading-snug cursor-pointer">
                {t.registrationExtra.acceptPrefix}<a href={`/${language}/terms`} target="_blank" className="text-ocean-ink underline">{t.registrationExtra.termsLinkText}</a>{t.registrationExtra.acceptSuffix}<a href={`/${language}/privacy`} target="_blank" className="text-ocean-ink underline">{t.registrationExtra.privacyLinkText}</a>
              </label>
            </div>
            <Button
              type="submit"
              size="lg"
              className="w-full h-12 text-base"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t.auth.registerButton}
                </>
              ) : (
                t.auth.registerButton
              )}
            </Button>
            <p className="text-center text-sm text-[var(--text-muted)] mt-4">
              {t.auth.alreadyHaveAccount}{" "}
              <Link href={login} className="text-ocean-ink hover:underline font-medium">
                {t.auth.loginLink}
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
