"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useIsDesktopApp } from "@/hooks/use-desktop";
import { useLanguage } from "@/hooks/use-translation";
import { authErrorText } from "@/lib/auth-error";
import { supabase } from "@/lib/supabase";

const PROVIDERS = [
  { id: "discord", logo: "/assets/Logo/Discord/discord_logo.svg", errorKey: "discordErrorTitle" },
  { id: "google", logo: "/assets/Logo/Google/google_logo.svg", errorKey: "googleErrorTitle" },
] as const;

/** Sign in or sign up with one tap, above the e-mail form. Discord comes
 *  first: the database lets only Discord accounts post, comment, react, report
 *  and follow (community_before_write). So a new account is offered Discord
 *  only; Google stays for people who already sign in with it. */
export function ProviderLogin({ next, divider, signUp = false, children }: { next: string; divider: string; signUp?: boolean; children?: ReactNode }) {
  const { t } = useLanguage();
  const isDesktopApp = useIsDesktopApp();
  const [loading, setLoading] = useState(false);

  const signIn = async ({ id, errorKey }: (typeof PROVIDERS)[number]) => {
    const title = t.loginExtra[errorKey];
    if (!supabase) {
      toast.error(title, { description: t.loginExtra.supabaseNotConfigured });
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: id,
        options: {
          // In the desktop app (tss-desktop) the sign-in runs in the person's
          // browser - Google refuses embedded windows - and the final redirect
          // goes to tss://, which the OS hands back to the app. The app then
          // opens /auth/callback with the code in its own window, where the
          // sign-in started.
          redirectTo: `${isDesktopApp ? "tss://" : `${window.location.origin}/`}auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      // signInWithOAuth returns the error instead of throwing it.
      if (error) {
        console.error(`${id} login error:`, error);
        toast.error(title, { description: authErrorText(error, t.auth.supabaseErrors) });
      }
    } catch {
      toast.error(title);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mb-5">
      <div className="grid auto-cols-fr grid-flow-col gap-3">
        {PROVIDERS.filter(({ id }) => !signUp || id === "discord").map((provider) => (
          <Button
            key={provider.id}
            type="button"
            onClick={() => signIn(provider)}
            disabled={loading}
            variant={provider.id === "google" ? "outline" : "default"}
            className={provider.id === "discord" ? "h-12 bg-[#5865F2] text-white hover:bg-[#4752C4]" : "h-12"}
          >
            <Image
              src={provider.logo}
              alt=""
              width={20}
              height={20}
              className={provider.id === "discord" ? "size-5 brightness-0 invert" : "size-5"}
            />
            {t.loginExtra[provider.id]}
          </Button>
        ))}
      </div>
      <p className="mt-3 text-pretty text-center text-sm text-muted-foreground">{t.loginExtra.discordNote}</p>
      {children}
      <div className="mt-5 flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-[var(--border-color)] after:h-px after:flex-1 after:bg-[var(--border-color)]">
        {divider}
      </div>
    </div>
  );
}
