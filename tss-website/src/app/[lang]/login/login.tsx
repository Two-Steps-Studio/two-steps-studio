"use client";

import { AuthCard } from "@/components/AuthCard";
import { ProviderLogin } from "@/components/ProviderLogin";
import { safeNextPath } from "@/lib/safe-next";
import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "@/lib/locale-navigation";
import Link from "@/components/locale-link";
import { useLanguage } from "@/hooks/use-translation";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { authErrorText } from "@/lib/auth-error";
import { Loader2 } from "lucide-react";
import { CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card";

export default function LoginPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  // Back to the page that sent the visitor here (Follow, a protected page...).
  const next = safeNextPath(searchParams.get("next"));
  const [loading, setLoading] = useState(false);
  // Said at the form: on a phone a toast covered the button.
  const [failure, setFailure] = useState("");
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  // Landed here from the confirmation link in the account-creation email
  // (see registration/actions.ts's redirectTo) - just a friendly toast, the
  // account itself is already confirmed by the time Supabase redirects here.
  useEffect(() => {
    if (searchParams.get("confirmed") === "1") {
      toast.success(t.auth.emailConfirmedSuccess);
    }
    // auth/callback could not finish a Discord or Google sign-in.
    if (searchParams.get("error") === "oauth_failed") {
      toast.error(t.auth.loginError, { description: t.loginExtra.oauthFailed });
    }
  }, [searchParams, t]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setFailure("");

    try {
      if (!supabase) {
        toast.error(t.loginExtra.connectionErrorTitle, {
          description: t.loginExtra.supabaseNotConfigured
        });
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });

        if (error) {
          setFailure(authErrorText(error, t.auth.supabaseErrors) || t.auth.loginError);
        } else {
          toast.success(t.auth.loginSuccess);
          // Force hard refresh to ensure session is fully loaded
          window.location.href = next;
        }
      }
    } catch (err: any) {
      const isFetchError = err.message?.includes("fetch");
      toast.error(isFetchError ? t.loginExtra.connectionErrorTitle : t.loginExtra.unexpectedErrorTitle, {
          description: isFetchError ? t.loginExtra.checkConnection : err.message
      });
      console.error(err);
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <AuthCard>
        <CardHeader className="space-y-2 relative z-10 text-center pb-4">
          <h1 className="headline font-display text-4xl font-normal leading-none">
            {t.auth.loginTitle}
          </h1>
        </CardHeader>
        <CardContent className="relative z-10 px-6 sm:px-10">
          <ProviderLogin next={next} divider={t.loginExtra.orWithEmail} />
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm">{t.auth.email}</Label>
              <Input
                id="email"
                name="email"
                autoComplete="email"
                type="email"
                placeholder={t.auth.emailPlaceholder}
                required
                value={formData.email}
                onChange={handleChange}
                className="h-12"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-sm">{t.auth.password}</Label>
                <Link
                  href="/forgot-password"
                  className="py-2 text-sm font-semibold text-ocean-ink hover:underline"
                >
                  {t.auth.forgotPassword}
                </Link>
              </div>
              <Input
                aria-invalid={failure ? true : undefined}
                aria-describedby={failure ? "login-failure" : undefined}
                id="password"
                name="password"
                autoComplete="current-password"
                type="password"
                required
                value={formData.password}
                onChange={handleChange}
                className="h-12"
              />
              {failure && <p id="login-failure" role="alert" className="text-sm font-semibold text-destructive">{failure}</p>}
            </div>
            <Button
              type="submit"
              disabled={loading}
              size="lg"
              className="w-full h-12 text-base"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  {t.loginExtra.loadingIn}
                </div>
              ) : (
                t.auth.loginButton
              )}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="relative z-10 flex flex-col">
          <div className="text-center text-sm">
            <p className="text-[var(--text-muted)]">
              {t.auth.noAccount}{" "}
              <Link href={searchParams.get("next") ? `/registration?next=${encodeURIComponent(next)}` : "/registration"} className="text-[var(--text)] hover:text-ocean-ink font-black hover:underline transition-colors">
                {t.auth.registerLink}
              </Link>
            </p>
          </div>
          
        </CardFooter>
    </AuthCard>
  );
}
