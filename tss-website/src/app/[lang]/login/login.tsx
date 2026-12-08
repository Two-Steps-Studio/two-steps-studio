"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "@/lib/locale-navigation";
import Link from "@/components/locale-link";
import Image from "next/image";
import { useLanguage } from "@/hooks/use-translation";
import { useIsDesktopApp } from "@/hooks/useElectron";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isDesktopApp = useIsDesktopApp();
  const [loading, setLoading] = useState(false);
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
  }, [searchParams, t]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);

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
          toast.error(t.auth.loginError, {
            description: error.message,
          });
        } else {
          toast.success(t.auth.loginSuccess);
          // Force hard refresh to ensure session is fully loaded
          window.location.href = "/profile";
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
  
  const handleGoogleLogin = async () => {
    try {
      if (!supabase) {
        toast.error(t.loginExtra.googleErrorTitle, {
          description: t.loginExtra.supabaseNotConfigured
        });
      } else {
        setLoading(true);
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            // In Electron, will-navigate bounces this whole OAuth flow out to
            // the user's regular browser (can't safely embed a Google/Discord
            // login form in-app) - redirecting back to a plain http://localhost
            // origin then just finishes the login in that external browser
            // instead of the app. tss:// is registered as this app's own
            // protocol (electron/main.js) so the OS hands the final redirect
            // back to the running app instead. The Tauri app (tss-desktop)
            // does the same and opens /auth/callback with the code in its
            // window, where the sign-in started.
            redirectTo: isDesktopApp
              ? "tss://auth/callback?next=/profile"
              : `${window.location.origin}/auth/callback?next=/profile`,
          },
        });
        // signInWithOAuth returns {data, error} and doesn't throw - a
        // provider-side failure (misconfigured/disabled) used to be
        // completely silent: no toast, no log, the button just re-enabled.
        if (error) {
          console.error("Google login error:", error);
          toast.error(t.loginExtra.googleErrorTitle, { description: error.message });
        }
      }
    } catch (err) {
      toast.error(t.loginExtra.googleErrorTitle);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-200px)] w-full items-center justify-center p-4">
      <Card className="w-full max-w-lg glass rounded-[2.5rem] shadow-2xl overflow-hidden relative border-black/10 dark:border-white/5">
        <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-general)]/15 via-transparent to-[var(--color-records)]/10 opacity-60 dark:opacity-60" />
        <CardHeader className="space-y-2 relative z-10 text-center pb-8">
          <div className="w-20 h-20 bg-[var(--surface-hover)] rounded-3xl mx-auto flex items-center justify-center mb-6 border border-[var(--border-color)] shadow-inner group">
             <Image 
               src="/assets/Logo/Glowne/Two Steps Studio Bez Tła.png" 
               alt="TSS" width={50} height={50} 
               className="group-hover:scale-110 transition-transform duration-500"
             />
          </div>
          <CardTitle className="text-4xl font-black italic tracking-tighter text-[var(--text)] font-[family-name:var(--font-space)]">
            {t.auth.loginTitle}
          </CardTitle>
          <CardDescription className="text-[var(--text-muted)] font-medium text-lg">
            {t.auth.loginSubtitle}
          </CardDescription>
        </CardHeader>
        <CardContent className="relative z-10 px-10">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-zinc-600 dark:text-zinc-300 ml-1 font-bold text-xs uppercase tracking-widest">{t.auth.email}</Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder={t.auth.emailPlaceholder}
                required
                value={formData.email}
                onChange={handleChange}
                className="h-12 rounded-2xl border-black/10 dark:border-white/10 bg-black/5 dark:bg-black/20 text-[var(--text)] focus:border-[var(--color-general)] focus:ring-1 focus:ring-[var(--color-general)] transition-all"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between ml-1">
                <Label htmlFor="password" className="text-zinc-600 dark:text-zinc-300 font-bold text-xs uppercase tracking-widest">{t.auth.password}</Label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-ocean-ink hover:underline font-bold"
                >
                  {t.auth.forgotPassword}
                </Link>
              </div>
              <Input
                id="password"
                name="password"
                type="password"
                required
                value={formData.password}
                onChange={handleChange}
                className="h-12 rounded-2xl border-black/10 dark:border-white/10 bg-black/5 dark:bg-black/20 text-[var(--text)] focus:border-[var(--color-general)] focus:ring-1 focus:ring-[var(--color-general)] transition-all"
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-14 rounded-2xl bg-black text-white dark:bg-white dark:text-black hover:bg-[var(--color-general)] dark:hover:bg-[var(--color-general)] hover:text-white font-black text-xl transition-all shadow-xl shadow-black/5 dark:shadow-white/5"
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
          
          <div className="relative my-10">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--border-color)]"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-transparent px-2 text-[var(--text-muted)] font-bold tracking-[0.3em]">{t.loginExtra.orLoginWith}</span>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <Button
              onClick={handleGoogleLogin}
              disabled={loading}
              variant="outline"
              className="h-12 rounded-2xl border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 text-[var(--text)] hover:bg-black/10 dark:hover:bg-white/10 font-bold text-sm tracking-tight transition-all flex items-center justify-center"
            >
              <Image 
                src="/assets/Logo/Google/google_logo.svg" 
                alt="Google" 
                width={20} 
                height={20} 
                className="mr-2"
              />
              {t.loginExtra.google}
            </Button>
            <Button
              onClick={async () => {
                if (!supabase) {
                  toast.error(t.loginExtra.discordErrorTitle, {
                    description: t.loginExtra.supabaseNotConfigured
                  });
                } else {
                  setLoading(true);
                  const { error } = await supabase.auth.signInWithOAuth({
                    provider: "discord",
                    options: {
                      redirectTo: isDesktopApp
                        ? "tss://auth/callback?next=/profile"
                        : `${window.location.origin}/auth/callback?next=/profile`,
                    },
                  });
                  // This didn't even read the returned error before - a
                  // provider-side failure looked identical to nothing
                  // happening at all when the button was clicked.
                  if (error) {
                    console.error("Discord login error:", error);
                    toast.error(t.loginExtra.discordErrorTitle, { description: error.message });
                  }
                  setLoading(false);
                }
              }}
              disabled={loading}
              className="h-12 rounded-2xl bg-[#5865F2] text-white hover:bg-[#4752C4] font-bold text-sm tracking-tight transition-all shadow-lg shadow-[#5865F2]/20 flex items-center justify-center"
            >
              <Image 
                src="/assets/Logo/Discord/discord_logo.svg" 
                alt="Discord" 
                width={20} 
                height={20} 
                className="mr-2 brightness-0 invert"
              />
              {t.loginExtra.discord}
            </Button>
          </div>
        </CardContent>
        <CardFooter className="relative z-10 flex flex-col gap-6 pt-6 pb-10">
          <div className="text-center text-sm">
            <p className="text-[var(--text-muted)]">
              {t.auth.noAccount}{" "}
              <Link href="/registration" className="text-[var(--text)] hover:text-ocean-ink font-black hover:underline transition-colors">
                {t.auth.registerLink}
              </Link>
            </p>
          </div>
          
          <div className="flex flex-col gap-2 pt-4 border-t border-[var(--border-color)] w-full items-center">
             <button 
                onClick={() => {
                   localStorage.clear();
                   sessionStorage.clear();
                   window.location.reload();
                }}
                className="text-[0.625rem] text-ocean-ink hover:underline opacity-40 font-black tracking-widest uppercase"
             >
                {t.loginExtra.clearSession}
             </button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
