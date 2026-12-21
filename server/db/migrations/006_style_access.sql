-- Style access (Postgres, schema reelthetic). Run after 005_credits.sql.
--
-- Every style is basic (everyone may use it) or premium (only users who unlocked it). Unlocks never expire, but
-- every edit still costs credits. A bundle unlock gives every style that is premium at that moment, one row each,
-- so a premium style added later is not part of an old bundle.
--
-- Also: set_plan, to move a user to another plan (used by the admin endpoint until payments exist).
-- Like 005, only the server (the database owner) may change anything or run the functions. Signed-in users may
-- read their own unlocks and every style's access level (RLS).

SET search_path = reelthetic;

-- One row per style that is NOT basic. A style without a row is basic, so a new style is never locked by accident.
-- (style_presets keeps one row per preset version, so the level lives here, keyed by the style id.)
CREATE TABLE style_access (
  style_id    text PRIMARY KEY,
  level       text NOT NULL DEFAULT 'premium' CHECK (level IN ('basic', 'premium')),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- One row per (user, premium style) the user may use forever.
CREATE TABLE style_unlocks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  style_id    text NOT NULL,
  -- single: bought this style. bundle: came with an "all premium styles" purchase. gift: given by hand.
  source      text NOT NULL CHECK (source IN ('single', 'bundle', 'gift')),
  note        text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, style_id)
);

-- May this user edit in this style? Basic styles: yes. Premium: only with an unlock.
CREATE FUNCTION style_allowed(p_user text, p_style text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = reelthetic AS $$
  SELECT coalesce((SELECT level FROM style_access WHERE style_id = p_style), 'basic') = 'basic'
      OR EXISTS (SELECT 1 FROM style_unlocks WHERE user_id = p_user AND style_id = p_style)
$$;

/*
 * Moves a user to another plan, starting a new billing cycle now: what is left of this month's credits expires
 * (in the ledger) and the new plan's monthly credits are granted. Top-up credits are not touched.
 */
CREATE FUNCTION set_plan(p_user text, p_plan text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = reelthetic AS $$
DECLARE
  lot record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM credit_plans WHERE id = p_plan) THEN RAISE EXCEPTION 'no plan %', p_plan; END IF;
  PERFORM credit_lock(p_user);  -- locks the account row until the end of this transaction

  FOR lot IN SELECT id, remaining FROM credit_lots WHERE user_id = p_user AND kind = 'monthly' AND remaining > 0 AND expires_at > now() LOOP
    UPDATE credit_lots SET remaining = 0, expires_at = now() WHERE id = lot.id;
    INSERT INTO credit_ledger (user_id, kind, delta, lot_id, balance_after, note)
    VALUES (p_user, 'expire', -lot.remaining, lot.id, credit_total(p_user), 'Plan changed to ' || p_plan);
  END LOOP;

  -- Clearing cycle_end makes credit_lock start a fresh cycle from the new anchor and grant the plan's credits.
  UPDATE credit_accounts SET plan = p_plan, cycle_anchor = now(), cycle_start = NULL, cycle_end = NULL, updated_at = now()
  WHERE user_id = p_user;
  PERFORM credit_lock(p_user);
  RETURN credit_status(p_user);
END $$;

-- Nobody but the server may run these.
REVOKE ALL ON FUNCTION style_allowed(text, text), set_plan(text, text) FROM PUBLIC, anon, authenticated;

-- Row level security: signed-in users read their own unlocks and the access levels; nobody but the server writes.
ALTER TABLE style_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE style_unlocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY levels_read ON style_access FOR SELECT TO authenticated USING (true);
CREATE POLICY own_unlocks ON style_unlocks FOR SELECT TO authenticated USING (user_id = my_user_id());
REVOKE ALL ON style_access, style_unlocks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON style_access, style_unlocks TO authenticated;
