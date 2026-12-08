-- Stop trusting user_metadata.provider_id as an identity, and stop users
-- writing their own balance / roles / admin flag.
--
-- 1) Every "is this my row?" check (profiles + user_inventory policies,
--    purchase_shop_item, pay_referral_reward) accepted
--    auth.jwt() -> 'user_metadata' ->> 'provider_id'. user_metadata is
--    editable by the user themselves (supabase.auth.updateUser({ data })),
--    so anyone could set provider_id to another user's profile id and pass
--    those checks. The Discord id now comes from auth.identities, which only
--    Supabase Auth writes.
-- 2) "Own profile - update" had no column limit, so a signed-in user could
--    set their own pln_balance, money, vip flags, discord_roles and
--    settings.isAdmin straight from the browser. Insert/update rights are
--    now limited to the columns the website actually writes with the
--    user's own session (profile-form.tsx, api/user/settings, the avatar
--    backfill in profile/page.tsx). Everything else stays service-role only
--    (bot, admin routes, SECURITY DEFINER functions).
--
-- Before running, list anything else that still trusts user_metadata
-- (this file only fixes what is in the repo):
--   SELECT tablename, policyname FROM pg_policies
--     WHERE qual ILIKE '%user_metadata%' OR with_check ILIKE '%user_metadata%';
--   SELECT proname FROM pg_proc WHERE prosrc ILIKE '%user_metadata%';
--
-- Run the whole file once in the Supabase SQL Editor. It is one
-- transaction: if any column below does not exist live, nothing changes.

BEGIN;

-- Discord id of the calling user, from auth.identities. NULL when the
-- account has no Discord identity.
CREATE OR REPLACE FUNCTION public.auth_discord_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT i.provider_id
  FROM auth.identities i
  WHERE i.user_id = auth.uid() AND i.provider = 'discord'
  ORDER BY i.created_at
  LIMIT 1
$$;

-- profiles policies: same shape as lock-down-profiles-rls.sql, with the
-- Discord id from auth.identities instead of user_metadata.
DROP POLICY IF EXISTS "Own profile - select" ON public.profiles;
CREATE POLICY "Own profile - select"
ON public.profiles FOR SELECT
USING (
  id::text = auth.uid()::text
  OR id::text = public.auth_discord_id()
);

DROP POLICY IF EXISTS "Own profile - update" ON public.profiles;
CREATE POLICY "Own profile - update"
ON public.profiles FOR UPDATE
USING (
  id::text = auth.uid()::text
  OR id::text = public.auth_discord_id()
)
WITH CHECK (
  id::text = auth.uid()::text
  OR id::text = public.auth_discord_id()
);

DROP POLICY IF EXISTS "Own profile - insert" ON public.profiles;
CREATE POLICY "Own profile - insert"
ON public.profiles FOR INSERT
WITH CHECK (
  id::text = auth.uid()::text
  OR id::text = public.auth_discord_id()
);

-- Column limits for writes made with a user's own session.
REVOKE INSERT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT INSERT (
  id, username, avatar_url, background, equipped_frame, equipped_nick_color,
  games_visible, records_visible, dev_visible, language, updated_at
) ON public.profiles TO authenticated;
-- id is included because supabase-js upsert sets every sent column on
-- conflict; the policy above still pins it to the caller's own row.
GRANT UPDATE (
  id, username, avatar_url, background, equipped_frame, equipped_nick_color,
  games_visible, records_visible, dev_visible, language, updated_at
) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "Users can view own inventory" ON public.user_inventory;
CREATE POLICY "Users can view own inventory"
ON public.user_inventory FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()::text
  OR user_id = public.auth_discord_id()
);

-- Same bodies as add-background-shop-items.sql / add-referrals.sql; only
-- the caller check changes.
CREATE OR REPLACE FUNCTION purchase_shop_item(p_user_id TEXT, p_item_id TEXT)
RETURNS TABLE(new_money INTEGER) AS $$
DECLARE
    v_price INTEGER;
    v_current_money INTEGER;
BEGIN
    IF auth.role() != 'service_role' THEN
        IF p_user_id IS NULL
           OR p_user_id IS DISTINCT FROM auth.uid()::text
              AND p_user_id IS DISTINCT FROM public.auth_discord_id() THEN
            RAISE EXCEPTION 'Unauthorized';
        END IF;
    END IF;

    SELECT price INTO v_price FROM shop_items WHERE id = p_item_id AND active = TRUE;
    IF v_price IS NULL THEN
        RAISE EXCEPTION 'Item not found or inactive';
    END IF;

    IF EXISTS (SELECT 1 FROM user_inventory WHERE user_id = p_user_id AND item_id = p_item_id) THEN
        RAISE EXCEPTION 'Item already owned';
    END IF;

    SELECT money INTO v_current_money FROM profiles WHERE id = p_user_id FOR UPDATE;
    IF v_current_money IS NULL THEN
        RAISE EXCEPTION 'Profile not found';
    END IF;
    IF v_current_money < v_price THEN
        RAISE EXCEPTION 'Insufficient balance';
    END IF;

    UPDATE profiles SET money = money - v_price WHERE id = p_user_id;
    INSERT INTO user_inventory (user_id, item_id) VALUES (p_user_id, p_item_id);

    RETURN QUERY SELECT money FROM profiles WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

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
