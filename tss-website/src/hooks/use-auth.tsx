"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { useRouter } from "@/lib/locale-navigation";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  signOut: async () => {},
});

/** Saved pages and API answers (public/sw.js) can hold the signed-out
 *  person's profile and balance; the next person at this computer must not
 *  see them offline. Every way of signing out ends in SIGNED_OUT. */
async function clearPrivateCaches() {
  localStorage.removeItem("pln_balance");
  if (!("caches" in window)) return;
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith("tss-pages-") || k.startsWith("tss-api-")).map((k) => caches.delete(k)));
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const cleanupSubscription = async () => {
      try {
        if (!supabase) {
          // There's no client to call getSession() on -- the previous
          // "fallback" here did `supabase?.auth.getSession?.()` on the very
          // client this branch had just confirmed was missing, which always
          // evaluated to undefined and threw on the destructure right after,
          // landing in the catch block below instead of exiting cleanly.
          console.warn("[useAuth] Supabase not configured - staying unauthenticated");
          setLoading(false);
          return;
        }

        // console.log("[useAuth] Initializing auth session...");

        const { data: { session }, error } = await supabase.auth.getSession();

        if (error) {
          console.error("[useAuth] Error getting session:", error);
          // Don't set loading to false on error - keep loading while user sees error state
          return;
        }

        console.log("[useAuth] Session retrieved:", session ? "authenticated" : "not authenticated");

        if (session) {
          setSession(session);
          setUser(session.user);
          setLoading(false);
          return;
        }

        setSession(null);
        setUser(null);
        setLoading(false);
      } catch (err) {
        console.error("[useAuth] Exception in auth initialization:", err);
        setLoading(false);
      }
    };

    let cleanup: (() => void) | undefined;

    cleanupSubscription();

    if (supabase) {
      try {
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
          async (_event, session) => {
            console.log("[useAuth] Auth state changed:", _event, session?.user?.id);
            
            if (_event === "SIGNED_OUT") void clearPrivateCaches();
            setSession(session);
            setUser(session?.user ?? null);
            // Don't set loading to false here - it's already false after getSession()
          }
        );

        // Store subscription reference for cleanup
        cleanup = () => {
          subscription?.unsubscribe();
          console.log("[useAuth] Subscription unsubscribed");
        };
      } catch (err) {
        console.error("[useAuth] Error setting up auth state change listener:", err);
      }
    }

    // Cleanup on unmount
    return cleanup;
  }, []);

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
