-- Cosmetics only from your own inventory (kenic 2026-12-09).
--
-- profiles.equipped_frame / equipped_nick_color (shop_items ids) and
-- profiles.background (a background name) are writable from the user's own
-- session (GRANT UPDATE in secure-profile-identity.sql), so a call straight
-- to the Supabase API could wear a paid frame without buying it - the
-- profile form only hides what you don't own. This trigger checks it in the
-- database for writes made as `authenticated`: the bot and server code
-- (service role) and SECURITY DEFINER functions are not affected.
--
-- Only changed values are checked, so saving a profile that already wears
-- something (e.g. a background granted before the catalog existed) keeps
-- working. Allowed: NULL (default look), the free "Two Steps Studio"
-- background, or an item in user_inventory for this profile.

CREATE OR REPLACE FUNCTION public.enforce_owned_cosmetics()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  -- supabase-js .upsert() fires BEFORE INSERT even when the row exists and
  -- the statement ends as an UPDATE; the UPDATE trigger checks the real
  -- changes then, so the INSERT pass must not judge unchanged values.
  IF TG_OP = 'INSERT' AND EXISTS (SELECT 1 FROM profiles WHERE id = NEW.id) THEN
    RETURN NEW;
  END IF;

  IF NEW.equipped_frame IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.equipped_frame IS DISTINCT FROM OLD.equipped_frame)
     AND NOT EXISTS (
       SELECT 1 FROM user_inventory ui JOIN shop_items si ON si.id = ui.item_id
       WHERE ui.user_id = NEW.id AND si.id = NEW.equipped_frame AND si.category = 'frame')
  THEN
    RAISE EXCEPTION 'cosmetic_not_owned: frame %', NEW.equipped_frame USING ERRCODE = '42501';
  END IF;

  IF NEW.equipped_nick_color IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.equipped_nick_color IS DISTINCT FROM OLD.equipped_nick_color)
     AND NOT EXISTS (
       SELECT 1 FROM user_inventory ui JOIN shop_items si ON si.id = ui.item_id
       WHERE ui.user_id = NEW.id AND si.id = NEW.equipped_nick_color AND si.category = 'nick_color')
  THEN
    RAISE EXCEPTION 'cosmetic_not_owned: nick color %', NEW.equipped_nick_color USING ERRCODE = '42501';
  END IF;

  -- Background only on UPDATE: a brand-new row gets the column default,
  -- whatever the live database has it set to.
  IF TG_OP = 'UPDATE' AND NEW.background IS NOT NULL AND NEW.background <> 'Two Steps Studio'
     AND NEW.background IS DISTINCT FROM OLD.background
     AND NOT EXISTS (
       SELECT 1 FROM user_inventory ui JOIN shop_items si ON si.id = ui.item_id
       WHERE ui.user_id = NEW.id AND si.category = 'background' AND si.value = NEW.background)
  THEN
    RAISE EXCEPTION 'cosmetic_not_owned: background %', NEW.background USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_owned_cosmetics ON public.profiles;
CREATE TRIGGER profiles_owned_cosmetics
  BEFORE INSERT OR UPDATE OF equipped_frame, equipped_nick_color, background ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_owned_cosmetics();
