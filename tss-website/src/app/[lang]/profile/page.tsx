"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@/lib/locale-navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage } from "@/hooks/use-translation";
import ProfileForm from "./profile-form";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { PublicProfileSettings } from "@/components/profile/PublicProfileSettings";
import { ProjectInvitations } from "@/components/projects/ProjectInvitations";
import { SettingsSection } from "@/components/SettingsSection";
import { Input } from "@/components/ui/input";
import { pillClass } from "@/lib/pill";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toProxiedAvatarUrl } from "@/lib/discord-avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Mail, Shield, Trophy, Link as LinkIcon, CheckCircle2, Lock, MessageSquare, Mic, Copy, Check, ShoppingBag, Crown, Zap, LayoutDashboard } from "lucide-react";
import { toast } from "sonner";
import { useIsAdmin } from "@/hooks/use-is-admin";
import LogoutButton from "./logout-button";
import Image from "next/image";
import Link from "@/components/locale-link";
import { BottomNavigation } from "@/components/BottomNavigation";
import { Achievement, RARITY_COLOR, achievementText, fetchAchievements, statForRequirement } from "@/lib/achievements";
import { intlLocale } from "@/lib/i18n";
import { getProfileId } from "@/lib/profile-id";
import { lockedUntil } from "@/lib/profile-moderation";

interface RankedUser {
    id: string;
    discord_id: string;
    username?: string;
    discord_name?: string;
    avatar_url?: string;
    level?: number;
    xp?: number;
    money?: number;
    rank: number;
}

const fetchRankingData = async () => {
    if (!supabase) return { usersByLevel: [] as RankedUser[], usersByMoney: [] as RankedUser[] };
    // public_profiles (not profiles) - leaderboard shows other users' rows,
    // and profiles' RLS is now owner-only. See db/migrations/lock-down-profiles-rls.sql.
    const { data: levelUsers } = await supabase.from("public_profiles").select("id, discord_id, username, avatar_url, level, xp").order("level", { ascending: false }).limit(100);
    const { data: moneyUsers } = await supabase.from("public_profiles").select("id, discord_id, username, avatar_url, money").order("money", { ascending: false }).limit(100);

    const usersByLevel: RankedUser[] = (levelUsers || []).map((u, idx: number) => ({
        ...u,
        rank: idx + 1,
        discord_id: u.discord_id || u.id
    }));
    const usersByMoney: RankedUser[] = (moneyUsers || []).map((u, idx: number) => ({
        ...u,
        rank: idx + 1,
        discord_id: u.discord_id || u.id
    }));


    return { usersByLevel, usersByMoney };
};

export default function ProfilePage() {
    const router = useRouter();
    const { t, language, messages } = useLanguage();
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [rankingLoaded, setRankingLoaded] = useState(false);
    const [user, setUser] = useState<any>(null);
    const isAdmin = useIsAdmin(user);
    const [profile, setProfile] = useState<any>(null);
    const [authChecked, setAuthChecked] = useState(false);
    const [rankingData, setRankingData] = useState<{ usersByLevel: any[]; usersByMoney: any[] }>({ usersByLevel: [], usersByMoney: [] });
    const [topTab, setTopTab] = useState<"level" | "money">("level");
    const [refLinkCopied, setRefLinkCopied] = useState(false);
    // Resolved hex value for profile?.equipped_nick_color, which stores a
    // shop_items.id reference, not the color directly.
    const [nickColorValue, setNickColorValue] = useState<string | null>(null);
    const [achievements, setAchievements] = useState<Achievement[]>([]);
    const [promoCode, setPromoCode] = useState("");
    const [redeemingPromo, setRedeemingPromo] = useState(false);

    useEffect(() => {
        const client = supabase;
        if (!client) {
            setAuthChecked(true);
            setLoading(false);
            return;
        }
        // onAuthStateChange (INITIAL_SESSION) and the getSession() fallback
        // below can both observe an active session on mount and call
        // fetchData concurrently. No await happens between the check and the
        // set, so this is safe even though both callers are async.
        let fetchStarted = false;

        const fetchData = async (currentUser: any) => {
            if (fetchStarted) return;
            fetchStarted = true;
            const discordId = getProfileId(currentUser);

            // Get profile with fallback
            const { data: initialProfile, error: profileError } = await client
                .from("profiles")
                .select("*")
                .eq("id", discordId)
                .maybeSingle();

            // No row yet is a new account; an error is not. Falling back to
            // zeros here would show an empty wallet and let "Save changes"
            // overwrite the real nick, avatar and cosmetics with blanks.
            if (profileError) {
                console.error("[Profile] load failed:", profileError.message);
                setLoadFailed(true);
                setLoading(false);
                return;
            }

            const profileData = initialProfile || { xp: 0, money: 0, bank: 0, level: 1, rank: "", discord_roles: [], pln_balance: 0 };

            // Set profile (but don't call setProfile twice for same event)
            setProfile(profileData);
            setLoading(false);

            // Ranking data (the leaderboard sidebar) is supplementary - it
            // used to be awaited BEFORE the profile fetch above, so a slow
            // or failed leaderboard query (two separate 100-row scans)
            // blocked the user's own profile from ever rendering, stuck
            // behind the loading spinner indefinitely. Fetch it after the
            // page already has something to show.
            fetchRankingData().then(setRankingData).catch(err => {
                console.error("[Profile] ranking fetch failed:", err);
            }).finally(() => setRankingLoaded(true));

            // Backfill profiles.avatar_url from the live Discord OAuth session the
            // first time it's missing - the bot never writes this column, so
            // anyone who never manually uploaded a custom avatar has it null,
            // and the public /profile/[id] view (no access to this session) had
            // nothing to fall back to. Fire-and-forget: doesn't block rendering,
            // and it's fine if it lands a moment after this render.
            const liveDiscordAvatar = currentUser.user_metadata?.avatar_url || currentUser.user_metadata?.picture;
            if (initialProfile && !initialProfile.avatar_url && liveDiscordAvatar) {
                client.from("profiles").update({ avatar_url: liveDiscordAvatar }).eq("id", discordId).then(({ error }) => {
                    if (error) console.error("[Profile] avatar_url backfill failed:", error.message);
                });
            }

            // Referral bonus: pay the referrer 500 coins once THIS account
            // shows a real, linked Discord identity - see
            // db/migrations/add-referrals.sql for why it's gated on that
            // rather than on signup itself. pay_referral_reward is a no-op
            // (returns false) if there's no referrer or it was already paid,
            // so it's safe to just call this on every visit rather than
            // tracking whether it's "worth" trying.
            const isCurrentlyDiscordLinked = currentUser.app_metadata?.provider === 'discord'
                || currentUser.identities?.some((id: any) => id.provider === 'discord');
            if (initialProfile?.referred_by && !initialProfile?.referral_reward_paid && isCurrentlyDiscordLinked) {
                client.rpc('pay_referral_reward', { p_user_id: discordId }).then(({ error }) => {
                    if (error) console.error("[Profile] referral payout failed:", error.message);
                });
            }
        };

        // Listen for auth changes FIRST, then check current session.
        // This handles BOTH cases: refresh (where onAuthStateChange may not
        // emit if session state hasn't changed) and initial load.
        const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_OUT') { router.push('/login'); return; }
            if (session?.user) {
                const sessionUser = session.user;
                setUser(sessionUser);
                setAuthChecked(true);
                // Never await a Supabase call inside this callback: it runs
                // while the auth lock is held, and every query needs that
                // lock, so awaiting here deadlocks until the 5 s lock timeout
                // (Supabase docs, onAuthStateChange). Run it after the
                // callback returns instead.
                setTimeout(() => void fetchData(sessionUser), 0);
            } else if (event === 'INITIAL_SESSION' && !session) {
                // Do NOT redirect here. /profile is already protected by
                // proxy.ts, which verifies the session server-side (via
                // supabase.auth.getUser()) before this page is ever sent to
                // the browser — reaching this code at all proves a valid
                // session exists. But the browser client's own session
                // hydration from storage is async, and onAuthStateChange
                // can fire this exact "no session yet" INITIAL_SESSION event
                // before that hydration finishes, well before the real
                // session arrives a moment later. Redirecting here raced
                // that hydration: it sent an authenticated user to /login,
                // whose middleware immediately bounced them back to
                // /profile since they *are* signed in, which remounted this
                // effect and repeated the race — an infinite reload loop
                // that ended only when the rate limiter kicked in. The
                // getSession() fallback below and the SIGNED_OUT branch
                // above are sufficient without this.
                setAuthChecked(true);
            }
        });

        // Synchronous fallback: check current session immediately.
        // This is the primary path for page refresh where no event is emitted.
        (async () => {
            try {
                const { data: { session: currentSession } } = await client.auth.getSession();
                if (currentSession?.user) {
                    setUser(currentSession.user);
                    setAuthChecked(true);
                    await fetchData(currentSession.user);
                }
            } catch (err) {
                console.error("[Profile] getSession fallback failed:", err);
            }
        })();

        return () => {
            subscription.unsubscribe();
        };
    }, [router]);

    // XP and coins grow on Discord meanwhile: read the row again when the
    // person comes back to this tab. (Was a Realtime subscription; Realtime
    // is switched off to spare the database's memory.)
    const profileId = profile?.id;
    useEffect(() => {
        const client = supabase;
        if (!client || !profileId) return;
        const refresh = async () => {
            const { data } = await client.from("profiles").select("*").eq("id", profileId).maybeSingle();
            if (data) setProfile((prev: any) => ({ ...prev, ...data }));
        };
        window.addEventListener("focus", refresh);
        return () => window.removeEventListener("focus", refresh);
    }, [profileId]);

    useEffect(() => {
        // Frames render straight from the shop_items.id (AvatarFrame picks
        // the matching SVG design) - only nick_color still needs its raw
        // hex value resolved from shop_items.
        const nickColorId = profile?.equipped_nick_color;
        if (!nickColorId || !supabase) {
            setNickColorValue(null);
            return;
        }
        supabase
            .from("shop_items")
            .select("value")
            .eq("id", nickColorId)
            .maybeSingle()
            .then(({ data }) => setNickColorValue(data?.value ?? null));
    }, [profile?.equipped_nick_color]);

    // Public catalog (RLS: "Anyone can view achievements") - fetched once,
    // "unlocked" is computed below from profile.level/total_messages/
    // total_voice_minutes rather than a separate user_achievements query.
    useEffect(() => {
        if (!supabase) return;
        fetchAchievements(supabase).then(setAchievements);
    }, []);

    if (loadFailed) {
        return (
            <div className="container mx-auto max-w-xl p-6 md:mt-6">
                <div role="alert" className="glass flex flex-col items-center gap-4 rounded-[var(--radius-card)] p-8 text-center">
                    <h1 className="text-2xl">{t.profile.loadErrorTitle}</h1>
                    <p className="text-muted-foreground">{t.profile.loadErrorDesc}</p>
                    <Button onClick={() => window.location.reload()}>{t.profile.retry}</Button>
                </div>
            </div>
        );
    }

    // Until the row is here there is nothing true to show: ProfileForm copies
    // the profile into its fields once, on mount.
    if (!authChecked || loading) {
        return (
            <div className="container mx-auto p-6 md:mt-6 max-w-6xl space-y-8">
                <div className="relative w-full min-h-[480px] md:min-h-0 md:aspect-[2/1] overflow-hidden rounded-2xl border-2 border-[var(--border-color)]">
                    <Skeleton className="h-full w-full" />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <div className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--card-bg)] p-6 space-y-4">
                        <Skeleton className="h-6 w-1/3" />
                        <Skeleton className="h-12 w-full rounded-2xl" />
                        <Skeleton className="h-12 w-full rounded-2xl" />
                        <Skeleton className="h-12 w-full rounded-2xl" />
                    </div>
                    <div className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--card-bg)] p-6 space-y-4">
                        <Skeleton className="h-6 w-1/3" />
                        {[...Array(5)].map((_, i) => (
                            <Skeleton key={i} className="h-16 w-full rounded-xl" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    const discordId = user ? getProfileId(user) : "";
    const isDiscordLinked = user?.app_metadata?.provider === 'discord' || user?.identities?.some((id: any) => id.provider === 'discord');
    const discordName = user?.user_metadata?.global_name || user?.user_metadata?.full_name || user?.email?.split("@")[0];
    // Real effects the shop's VIP/SVIP/MVIP/X2/X3 items grant (see
    // tss-dc-bot/economyBonus.js) had nowhere on the site showing they're
    // active - a purchase that visibly does nothing until your next /work
    // is a bad experience even when it's working correctly.
    const vipTier = profile?.mvip_status ? "MVIP" : profile?.svip_status ? "SVIP" : profile?.vip_status ? "VIP" : null;
    const multiplierActive = profile?.multiplier > 1 && profile?.multiplier_expires_at && new Date(profile.multiplier_expires_at) > new Date();
    const topList = topTab === "level" ? rankingData.usersByLevel : rankingData.usersByMoney;
    const referralLink = discordId && typeof window !== "undefined"
        ? `${window.location.origin}/registration?ref=${discordId}`
        : "";

    const copyReferralLink = async () => {
        try {
            await navigator.clipboard.writeText(referralLink);
            setRefLinkCopied(true);
            toast.success(t.profile.referralCopied);
            setTimeout(() => setRefLinkCopied(false), 2000);
        } catch {
            toast.error(t.profile.referralCopyError);
        }
    };

    const redeemPromoCode = async () => {
        if (!promoCode.trim()) return;
        setRedeemingPromo(true);
        try {
            const res = await fetch("/api/promo/redeem", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code: promoCode.trim() }),
            });
            const data = await res.json();
            if (!res.ok) {
                const errors = t.profile.promoErrors;
                toast.error(errors[data.code as keyof typeof errors] ?? errors.invalid);
                return;
            }
            const parts = [];
            if (data.rewardMoney > 0) parts.push(`${data.rewardMoney} ${t.profile.promoCoins}`);
            if (data.rewardXp > 0) parts.push(`${data.rewardXp} XP`);
            toast.success(t.profile.promoRedeemed.replace("{rewards}", parts.join(" + ")));
            setPromoCode("");
            setProfile((p: any) => (p ? { ...p, money: data.newMoney } : p));
        } catch {
            toast.error(t.profile.promoFailed);
        } finally {
            setRedeemingPromo(false);
        }
    };

    return (
        <div className="mx-auto w-full max-w-6xl space-y-10 pb-16" suppressHydrationWarning>

            {/* ── PROFIL ── the same header as /u/<handle>, with the owner's badges under the name. */}
            <ProfileHeader
                profile={{ ...profile, avatar_url: toProxiedAvatarUrl(profile?.avatar_url || (!lockedUntil(profile?.avatar_locked_until) && (user?.user_metadata?.avatar_url || user?.user_metadata?.picture)) || null, 256) }}
                name={profile?.username || discordName || t.nav.userFallback}
                nickColor={nickColorValue}
                texts={messages.publicProfile}
            >
                <div className="flex flex-wrap items-center gap-1.5">
                    {/* Narrow screens have no side menu, where the way to the panel is. */}
                    {isAdmin && (
                        <Button asChild variant="outline" size="sm" className="h-9 gap-2 rounded-full text-xs lg:hidden">
                            <Link href="/admin">
                                <LayoutDashboard size={14} aria-hidden /> {t.nav.adminPanel}
                            </Link>
                        </Button>
                    )}
                    {isDiscordLinked ? (
                        <Badge variant="outline" className="gap-1.5 border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 size={12} /> {t.profile.discordVerified}
                        </Badge>
                    ) : (
                        <Button asChild variant="outline" size="sm" className="h-7 gap-2 rounded-full text-xs">
                            {/* Linking happens in Settings > Integrations (Discord OAuth). */}
                            <Link href="/settings#integrations">
                                <LinkIcon size={12} /> {t.profile.connectDiscord}
                            </Link>
                        </Button>
                    )}
                    {vipTier && (
                        <Badge variant="outline" className="gap-1.5 border-amber-500/40 text-amber-700 dark:text-amber-300">
                            <Crown size={12} /> {vipTier}
                        </Badge>
                    )}
                    {multiplierActive && (
                        <Badge variant="outline" className="gap-1.5 text-ocean-ink">
                            <Zap size={12} /> x{profile.multiplier} {t.profile.multiplierUntil} {new Date(profile.multiplier_expires_at).toLocaleDateString(intlLocale(language))}
                        </Badge>
                    )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1.5"><Mail size={13} aria-hidden="true" /> {user?.email}</span>
                    <span className="flex items-center gap-1.5"><Shield size={13} aria-hidden="true" /> ID: {user?.id.slice(0, 8)}</span>
                </div>
            </ProfileHeader>

            {/* One flat list of sections under the header: money, ranking,
                achievements, then everything the owner can change. */}
            <div>
            <SettingsSection title={t.profile.statistics} className="border-t-0 pt-0 md:pt-0">
                <dl className="grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-3">
                    {[
                        { label: t.profile.wallet, value: (profile?.money ?? 0).toLocaleString(intlLocale(language)), coin: true },
                        { label: t.profile.bank, value: (profile?.bank ?? 0).toLocaleString(intlLocale(language)), coin: true },
                        { label: t.profile.plnBalance, value: `${(profile?.pln_balance ?? 0).toLocaleString(intlLocale(language), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`, coin: false },
                    ].map((s) => (
                        <div key={s.label} className="flex flex-col-reverse gap-1">
                            <dt className="text-sm text-muted-foreground">{s.label}</dt>
                            <dd className="flex items-center gap-2 font-display text-3xl leading-none md:text-4xl">
                                {s.value}
                                {s.coin && <Image src="/assets/discord/coin/Coin_TSS.png" alt="" width={26} height={26} />}
                            </dd>
                        </div>
                    ))}
                </dl>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Button asChild className="h-11">
                        <Link href="/profile/cosmetics">
                            <ShoppingBag aria-hidden="true" />
                            {t.profile.goToShop}
                        </Link>
                    </Button>
                    <div className="flex min-w-0 flex-1 gap-2 sm:max-w-sm">
                        <Input
                            value={promoCode}
                            onChange={(e) => setPromoCode(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && redeemPromoCode()}
                            placeholder={t.profile.promoCodePlaceholder}
                            aria-label={t.profile.promoCodePlaceholder}
                            className="h-11 bg-[var(--card-bg)]"
                        />
                        <Button variant="outline" className="h-11 shrink-0" disabled={redeemingPromo || !promoCode.trim()} onClick={redeemPromoCode}>
                            {t.profile.redeemCode}
                        </Button>
                    </div>
                </div>
            </SettingsSection>

            <SettingsSection title={t.profile.referralTitle} hint={t.profile.referralDescription}>
                <div className="flex max-w-xl gap-2">
                    <Input
                        readOnly
                        aria-label={t.profile.referralTitle}
                        value={referralLink}
                        onFocus={(e) => e.target.select()}
                        className="h-11 truncate bg-[var(--card-bg)]"
                    />
                    <Button type="button" size="icon" variant="outline" onClick={copyReferralLink} aria-label={t.profile.referralCopy} className="size-11 shrink-0">
                        {refLinkCopied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                    </Button>
                </div>
            </SettingsSection>

            <SettingsSection title={t.profile.leaderboard}>
                <div className="mb-4 flex flex-wrap gap-2">
                    {([["level", t.profile.levels], ["money", t.profile.money]] as const).map(([tab, label]) => (
                        <button key={tab} type="button" aria-pressed={topTab === tab} onClick={() => setTopTab(tab)} className={pillClass(topTab === tab)}>
                            {label}
                        </button>
                    ))}
                </div>
                {topList.length === 0 ? (
                    <p className="text-muted-foreground">{rankingLoaded ? t.profile.leaderboardEmpty : t.profile.loading}</p>
                ) : (
                    <ol className="max-h-[26rem] overflow-y-auto">
                        {topList.map((u) => (
                            // Route by u.id (profiles.id, the Discord snowflake used
                            // consistently everywhere else - proxy.ts, RLS, RPCs) rather
                            // than the separate profiles.discord_id column, which can be
                            // empty/stale and pointed the public profile lookup at nothing.
                            <li key={u.id} className="border-b border-[var(--border-color)] last:border-0">
                                <Link
                                    href={`/profile/${u.id}`}
                                    className={cn("flex items-center gap-4 rounded-xl px-3 py-3 transition-colors hover:bg-[var(--surface-hover)]", u.id === discordId && "bg-ocean-bg text-ocean-ink")}
                                >
                                    <span className={cn("w-8 shrink-0 text-center tabular-nums", u.rank <= 3 ? "font-display text-2xl" : "font-semibold text-muted-foreground")}>{u.rank}</span>
                                    <Avatar className="h-9 w-9 shrink-0">
                                        <AvatarImage src={toProxiedAvatarUrl(u.avatar_url)} />
                                        <AvatarFallback className="bg-[var(--surface-hover)] text-xs font-bold">
                                            {(u.username || u.discord_name || "?")[0]}
                                        </AvatarFallback>
                                    </Avatar>
                                    <span className="min-w-0 flex-1 truncate font-semibold">{u.username || u.discord_name || (u.discord_id ? u.discord_id.slice(0, 14) : t.profile.unknown)}</span>
                                    <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                                        {topTab === "level" ? `${t.profile.levelLabel} ${u.level ?? 1}` : `${((u.money ?? 0) / 1000).toFixed(1)}K ${t.profile.coinsShort}`}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ol>
                )}
            </SettingsSection>

            {/* ── OSIĄGNIĘCIA ── */}
            {achievements.length > 0 && (
                <SettingsSection title={t.profile.achievements}>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {achievements.map((a) => {
                                    const current = statForRequirement(a.requirement_type, profile);
                                    const target = a.requirement_value || 1;
                                    const unlocked = current >= target;
                                    const color = RARITY_COLOR[a.rarity] || RARITY_COLOR.common;
                                    const text = achievementText(a, language);
                                    const icon = a.requirement_type === "messages"
                                        ? <MessageSquare size={20} />
                                        : a.requirement_type === "voice_minutes"
                                        ? <Mic size={20} />
                                        : <Trophy size={20} />;

                                    return (
                                        <div
                                            key={a.id}
                                            title={text.description}
                                            className={cn(
                                                "flex items-center gap-3 p-4 rounded-2xl border transition-all",
                                                unlocked ? "bg-[var(--card-bg)]" : "bg-[var(--surface)]"
                                            )}
                                            style={{ borderColor: unlocked ? color : "var(--border-color)" }}
                                        >
                                            <div
                                                className={cn(
                                                    "h-11 w-11 rounded-full flex items-center justify-center text-lg shrink-0 overflow-hidden",
                                                    !unlocked && "opacity-40 grayscale"
                                                )}
                                                style={a.image_url ? undefined : { backgroundColor: unlocked ? `${color}22` : "transparent", color: unlocked ? color : "var(--text)" }}
                                            >
                                                {a.image_url ? (
                                                    <Image src={a.image_url} alt="" width={44} height={44} className="h-full w-full object-cover" />
                                                ) : (
                                                    icon
                                                )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-bold text-sm text-[var(--text)] truncate">{text.name}</span>
                                                    {!unlocked && <Lock size={11} className="text-[var(--text-muted)] shrink-0" />}
                                                </div>
                                                <p className="text-xs text-[var(--text-muted)] truncate">{text.description}</p>
                                                {!unlocked && (
                                                    <p className="text-[0.625rem] font-bold text-[var(--text-muted)] mt-0.5">
                                                        {Math.min(current, target).toLocaleString(intlLocale(language))} / {target.toLocaleString(intlLocale(language))}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                </SettingsSection>
            )}

            <SettingsSection title={t.profileForm.editProfile}>
                <ProfileForm
                    user={user}
                    discordId={discordId}
                    profile={profile}
                    onUpdated={(p) => setProfile({ ...profile, ...p })}
                />
            </SettingsSection>

            {discordId && <ProjectInvitations profileId={discordId} />}

            {/* /u/<handle> */}
            {discordId && (
                <SettingsSection title={t.publicProfile.settingsTitle} hint={t.publicProfile.settingsLead}>
                    <PublicProfileSettings profileId={discordId} />
                </SettingsSection>
            )}

            <div className="border-t-2 border-[var(--text)] pt-8">
                <LogoutButton />
            </div>
            </div>
            <BottomNavigation />
        </div>
    );
}