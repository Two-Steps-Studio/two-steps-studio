-- Security audit 2026-12-12 (Cloudflare security-audit skill, THREAT-MODEL.md).
--
-- 1. afk_fishing_sessions (tss-dc-bot/db/afk_fishing_sessions_schema.sql) was
--    created without row level security. Supabase grants new public tables
--    to anon and authenticated, so anyone with the site's public anon key
--    could read, add, change or delete AFK sessions: start a session for
--    another member (the bot then spends their coins on bait after its next
--    restart), point the summary at any channel the bot can post in, or
--    wipe every running session. Only the bot (service role) uses the table.
--
-- 2. The bot's coin and XP functions (atomic_mutations.sql) and
--    redeem_promo_code take any p_user_id and check no caller, by design:
--    only the service role should call them. Postgres lets PUBLIC execute
--    a new function, so today only RLS and the column grants on profiles
--    stop a browser from calling them. Execute is now limited to the
--    service role, so one wrong policy can't turn them into a coin printer.
--
-- 3. pay_referral_reward paid the referrer for any referred account, while
--    the site only calls it once the account has a Discord login
--    (profile/page.tsx). Calling the RPC straight from the browser skipped
--    that condition, so throwaway e-mail accounts paid out referral coins.
--    The Discord condition now lives in the function too.
--
-- HOW TO APPLY: part of src/db/rebuild-all.sql; safe to run repeatedly.
-- Parts whose table or function is not there yet are skipped.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.afk_fishing_sessions') IS NOT NULL THEN
    ALTER TABLE public.afk_fishing_sessions ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON public.afk_fishing_sessions FROM anon, authenticated;
  END IF;
END $$;

DO $$
DECLARE
  f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'increment_profile_money', 'apply_work_reward', 'deposit_to_bank',
        'withdraw_from_bank', 'pay_transfer', 'apply_xp_money_reward',
        'purchase_gear_upgrade', 'apply_daily_reward', 'apply_weekly_reward',
        'redeem_promo_code'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

-- Same body as secure-profile-identity.sql, plus the Discord condition.
CREATE OR REPLACE FUNCTION pay_referral_reward(p_user_id TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    v_referred_by TEXT;
    v_already_paid BOOLEAN;
BEGIN
    IF p_user_id IS NULL
       OR p_user_id IS DISTINCT FROM auth.uid()::text
          AND p_user_id IS DISTINCT FROM public.auth_discord_id() THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    -- The reward is for bringing a Discord member, as on the profile page.
    IF public.auth_discord_id() IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT referred_by, referral_reward_paid INTO v_referred_by, v_already_paid
    FROM profiles WHERE id = p_user_id;

    IF v_referred_by IS NULL OR v_already_paid THEN
        RETURN FALSE;
    END IF;

    UPDATE profiles SET money = money + 500 WHERE id = v_referred_by;
    UPDATE profiles SET referral_reward_paid = TRUE WHERE id = p_user_id;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMIT;
