-- Premium styles, sign-up bonus and referrals (Postgres, schema reelthetic). Run after 006_style_access.sql.
--
-- 1. r6 and r7 become premium: users need an unlock (one style or the bundle) to edit in them.
-- 2. Every account can claim a sign-up bonus once. If it came through a friend's referral link (and is less than
--    7 days old), both get referral credits; each referrer is rewarded for at most p_cap friends.
-- Like 005 and 006, only the server (the database owner) may run the functions or change anything.

SET search_path = reelthetic;

INSERT INTO style_access (style_id, level) VALUES
  ('r6-chest-neon-cards', 'premium'),
  ('r7-poster-behind-head', 'premium')
ON CONFLICT (style_id) DO UPDATE SET level = excluded.level, updated_at = now();

-- One short code per user for their referral link (/signup?ref=CODE). Made the first time it is asked for.
CREATE TABLE referral_codes (
  user_id     text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code        text NOT NULL UNIQUE CHECK (code ~ '^[A-Z2-9]{8}$'),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- One row per account that claimed its sign-up bonus, and who referred it (if anyone was rewarded for it).
CREATE TABLE signup_bonuses (
  user_id      text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  referred_by  text REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX signup_bonuses_referrer ON signup_bonuses (referred_by) WHERE referred_by IS NOT NULL;

-- The user's referral code, made on first use. Letters and digits that can't be confused (no 0/O, 1/I).
CREATE FUNCTION referral_code(p_user text) RETURNS text
LANGUAGE plpgsql SET search_path = reelthetic AS $$
DECLARE
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
BEGIN
  SELECT code INTO c FROM referral_codes WHERE user_id = p_user;
  IF FOUND THEN RETURN c; END IF;
  LOOP
    c := '';
    FOR i IN 1..8 LOOP
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    END LOOP;
    BEGIN
      INSERT INTO referral_codes (user_id, code) VALUES (p_user, c);
      RETURN c;
    EXCEPTION WHEN unique_violation THEN
      -- Either this user got a code at the same moment (return it) or the code was taken (try another).
      SELECT code INTO c FROM referral_codes WHERE user_id = p_user;
      IF FOUND THEN RETURN c; END IF;
    END;
  END LOOP;
END $$;

/*
 * Gives the sign-up bonus once per account, all or nothing. p_ref is the referral code the user arrived with
 * (or null). Referral credits only when the code belongs to someone else and this account is less than 7 days
 * old; the referrer is rewarded for at most p_cap friends. Returns what was given.
 */
CREATE FUNCTION claim_signup_bonus(p_user text, p_ref text, p_welcome integer, p_referral integer, p_cap integer)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = reelthetic AS $$
DECLARE
  referrer text;
  is_new boolean;
  rewarded integer;
BEGIN
  SELECT user_id INTO referrer FROM referral_codes WHERE code = upper(trim(coalesce(p_ref, '')));
  SELECT created_at::timestamptz > now() - interval '7 days' INTO is_new FROM users WHERE id = p_user;
  IF referrer = p_user OR NOT coalesce(is_new, false) THEN referrer := NULL; END IF;

  -- The primary key makes this happen once, even if two requests arrive together.
  INSERT INTO signup_bonuses (user_id, referred_by) VALUES (p_user, referrer) ON CONFLICT (user_id) DO NOTHING;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'already_claimed'); END IF;

  IF p_welcome > 0 THEN PERFORM grant_credits(p_user, p_welcome, 'topup', 'Welcome bonus'); END IF;
  IF referrer IS NULL OR p_referral <= 0 THEN
    RETURN jsonb_build_object('ok', true, 'welcome', p_welcome, 'referral', 0);
  END IF;

  PERFORM grant_credits(p_user, p_referral, 'topup', 'Referral bonus');
  SELECT count(*) INTO rewarded FROM signup_bonuses WHERE referred_by = referrer;
  IF rewarded <= p_cap THEN
    PERFORM grant_credits(referrer, p_referral, 'topup', 'A friend joined with your link');
  END IF;
  RETURN jsonb_build_object('ok', true, 'welcome', p_welcome, 'referral', p_referral);
END $$;

REVOKE ALL ON FUNCTION referral_code(text), claim_signup_bonus(text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;

ALTER TABLE referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE signup_bonuses ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_code ON referral_codes FOR SELECT TO authenticated USING (user_id = my_user_id());
CREATE POLICY own_bonus ON signup_bonuses FOR SELECT TO authenticated USING (user_id = my_user_id());
REVOKE ALL ON referral_codes, signup_bonuses FROM PUBLIC, anon, authenticated;
GRANT SELECT ON referral_codes, signup_bonuses TO authenticated;
