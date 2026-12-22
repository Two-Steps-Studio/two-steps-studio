-- Economy corrections from /admin/economy: coins, bank, PLN balance and VIP
-- flags change only through admin_adjust_economy(), each with a reason and
-- a row in economy_adjustments, and any of them can be undone once
-- (admin_revert_economy). Called by the site's server code with the
-- service role after its own role check (PLN: Owner only); no browser role
-- can read the table or run the functions.

CREATE TABLE IF NOT EXISTS public.economy_adjustments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id text NOT NULL,
  field text NOT NULL CHECK (field IN ('money', 'bank', 'pln_balance', 'vip_status', 'svip_status', 'mvip_status')),
  delta numeric(14, 2),
  before_value text,
  after_value text,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 300),
  actor_id text NOT NULL,
  reverts bigint UNIQUE REFERENCES public.economy_adjustments (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS economy_adjustments_user_idx ON public.economy_adjustments (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS economy_adjustments_created_idx ON public.economy_adjustments (created_at DESC);

ALTER TABLE public.economy_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.economy_adjustments FROM anon, authenticated;

-- p_delta for money/bank/pln_balance (money and bank: whole coins), p_flag
-- for the VIP flags. A balance never goes below zero: 'insufficient_funds'.
CREATE OR REPLACE FUNCTION public.admin_adjust_economy(
  p_user text, p_field text, p_delta numeric, p_flag boolean, p_reason text, p_actor text, p_reverts bigint DEFAULT NULL
) RETURNS public.economy_adjustments
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_before text;
  v_after text;
  v_row public.economy_adjustments;
BEGIN
  IF p_field IN ('money', 'bank', 'pln_balance') THEN
    IF p_delta IS NULL OR p_delta = 0 THEN RAISE EXCEPTION 'bad_amount'; END IF;
    IF p_field <> 'pln_balance' AND p_delta <> trunc(p_delta) THEN RAISE EXCEPTION 'bad_amount'; END IF;
    IF p_field = 'pln_balance' AND p_delta <> round(p_delta, 2) THEN RAISE EXCEPTION 'bad_amount'; END IF;
  ELSIF p_field IN ('vip_status', 'svip_status', 'mvip_status') THEN
    IF p_flag IS NULL THEN RAISE EXCEPTION 'bad_amount'; END IF;
  ELSE
    RAISE EXCEPTION 'bad_field';
  END IF;

  EXECUTE format('SELECT coalesce(%I, %s)::text FROM profiles WHERE id = $1 FOR UPDATE', p_field,
                 CASE WHEN p_delta IS NULL THEN 'false' ELSE '0' END)
    INTO v_before USING p_user;
  IF v_before IS NULL THEN RAISE EXCEPTION 'user_not_found'; END IF; -- EXECUTE leaves FOUND alone; coalesce makes NULL mean "no row"

  IF p_delta IS NOT NULL THEN
    IF v_before::numeric + p_delta < 0 THEN RAISE EXCEPTION 'insufficient_funds'; END IF;
    v_after := (v_before::numeric + p_delta)::text;
    EXECUTE format('UPDATE profiles SET %I = coalesce(%I, 0) + $1 WHERE id = $2', p_field, p_field) USING p_delta, p_user;
  ELSE
    v_after := p_flag::text;
    EXECUTE format('UPDATE profiles SET %I = $1 WHERE id = $2', p_field) USING p_flag, p_user;
  END IF;

  INSERT INTO economy_adjustments (user_id, field, delta, before_value, after_value, reason, actor_id, reverts)
  VALUES (p_user, p_field, p_delta, v_before, v_after, p_reason, p_actor, p_reverts)
  RETURNING * INTO v_row;
  RETURN v_row;
END $$;

-- Undo one correction: the opposite amount, or the flag as it was before.
-- Once only (economy_adjustments.reverts is unique), never an undo itself.
CREATE OR REPLACE FUNCTION public.admin_revert_economy(p_id bigint, p_actor text)
RETURNS public.economy_adjustments
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_orig public.economy_adjustments;
BEGIN
  SELECT * INTO v_orig FROM economy_adjustments WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF v_orig.reverts IS NOT NULL THEN RAISE EXCEPTION 'is_revert'; END IF;
  IF EXISTS (SELECT 1 FROM economy_adjustments WHERE reverts = p_id) THEN RAISE EXCEPTION 'already_reverted'; END IF;
  RETURN admin_adjust_economy(
    v_orig.user_id, v_orig.field,
    CASE WHEN v_orig.delta IS NULL THEN NULL ELSE -v_orig.delta END,
    CASE WHEN v_orig.delta IS NULL THEN v_orig.before_value::boolean END,
    format('Cofnięcie #%s', p_id), p_actor, p_id);
END $$;

REVOKE ALL ON FUNCTION public.admin_adjust_economy(text, text, numeric, boolean, text, text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_revert_economy(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_economy(text, text, numeric, boolean, text, text, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_revert_economy(bigint, text) TO service_role;
