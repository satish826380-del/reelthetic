-- Credits (Postgres, schema reelthetic). 1 credit = up to 30 s of video, rounded up; at most 180 s (6 credits).
-- Plans give monthly credits that reset each billing cycle; top-ups last 12 months. Spending takes monthly credits
-- first, then top-ups expiring soonest. Every grant, spend, refund and expiry is a row in credit_ledger.
--
-- Only the server changes anything, through the functions below (which nobody else may run). Signed-in users may
-- read their own rows (RLS), matched through users.auth_id = auth.uid(); they can't write any of them.

SET search_path = reelthetic;

-- The Supabase Auth id of each account, so RLS can tell whose row is whose. Filled at sign-in; backfilled here.
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_id uuid UNIQUE;
UPDATE users u SET auth_id = a.id FROM auth.users a WHERE u.auth_id IS NULL AND lower(a.email) = lower(u.email);

CREATE TABLE credit_plans (
  id               text PRIMARY KEY,
  name             text NOT NULL,
  monthly_credits  integer NOT NULL CHECK (monthly_credits >= 0),
  price_inr        integer NOT NULL CHECK (price_inr >= 0)
);
INSERT INTO credit_plans (id, name, monthly_credits, price_inr) VALUES
  ('free', 'Free', 3, 0),
  ('creator', 'Creator', 40, 199),
  ('pro', 'Pro', 120, 499);

CREATE TABLE credit_accounts (
  user_id      text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan         text NOT NULL DEFAULT 'free' REFERENCES credit_plans(id),
  -- The billing cycle runs monthly from this moment: anchor, anchor + 1 month, ...
  cycle_anchor timestamptz NOT NULL DEFAULT now(),
  cycle_start  timestamptz,
  cycle_end    timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- One row per grant. `remaining` goes down as credits are spent and back up on a refund.
CREATE TABLE credit_lots (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('monthly', 'topup')),
  amount      integer NOT NULL CHECK (amount > 0),
  remaining   integer NOT NULL CHECK (remaining >= 0 AND remaining <= amount),
  granted_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  note        text NOT NULL DEFAULT ''
);
CREATE INDEX credit_lots_live ON credit_lots (user_id, expires_at) WHERE remaining > 0;

CREATE TABLE edits (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- Sent by the model for each new video; the same id never charges twice.
  request_id           text NOT NULL CHECK (length(request_id) BETWEEN 1 AND 200),
  style_id             text NOT NULL,
  video_name           text NOT NULL DEFAULT '',
  duration_s           numeric(7, 2) NOT NULL CHECK (duration_s > 0 AND duration_s <= 180),
  credits              integer NOT NULL CHECK (credits BETWEEN 1 AND 6),
  status               text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'failed', 'refunded', 'refund_denied')),
  -- active: paid and usable. failed: the model reported it failed and asked for a refund (you review it).
  -- refunded: credits given back. refund_denied: you looked at the request and said no.
  -- The style's preset can be fetched again for free until then.
  preset_until         timestamptz NOT NULL,
  failure_reason       text,
  refund_requested_at  timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, request_id)
);
CREATE INDEX edits_user ON edits (user_id, created_at DESC);

CREATE TABLE credit_ledger (
  id             bigserial PRIMARY KEY,
  user_id        text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at             timestamptz NOT NULL DEFAULT now(),
  kind           text NOT NULL CHECK (kind IN ('grant', 'spend', 'refund', 'expire')),
  -- Positive for grants and refunds, negative for spends and expiries.
  delta          integer NOT NULL,
  lot_id         uuid REFERENCES credit_lots(id) ON DELETE SET NULL,
  edit_id        uuid REFERENCES edits(id) ON DELETE SET NULL,
  balance_after  integer NOT NULL CHECK (balance_after >= 0),
  note           text NOT NULL DEFAULT ''
);
CREATE INDEX credit_ledger_user ON credit_ledger (user_id, at DESC, id DESC);

-- Credits a video of `seconds` costs: one per started 30 s. Null when it can't be edited (0, or over 3 minutes).
CREATE FUNCTION credits_for(seconds numeric) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path = reelthetic AS $$
  SELECT CASE WHEN seconds IS NULL OR seconds <= 0 OR seconds > 180 THEN NULL ELSE ceil(seconds / 30.0)::integer END
$$;

-- Credits the user can spend right now.
CREATE FUNCTION credit_total(p_user text) RETURNS integer
LANGUAGE sql STABLE SET search_path = reelthetic AS $$
  SELECT coalesce(sum(remaining), 0)::integer FROM credit_lots WHERE user_id = p_user AND remaining > 0 AND expires_at > now()
$$;

/*
 * Locks the user's account (creating it on first use) and brings it up to date: expires lots whose time has
 * passed and, at the start of each billing cycle, replaces the monthly credits. Every other function calls this
 * first, inside its own transaction, so two calls for the same user never interleave.
 */
CREATE FUNCTION credit_lock(p_user text) RETURNS credit_accounts
LANGUAGE plpgsql SET search_path = reelthetic AS $$
DECLARE
  acc credit_accounts;
  lot record;
  months integer;
  monthly integer;
BEGIN
  INSERT INTO credit_accounts (user_id) VALUES (p_user) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO acc FROM credit_accounts WHERE user_id = p_user FOR UPDATE;

  -- Expiries first, each one in the ledger.
  FOR lot IN SELECT id, remaining FROM credit_lots WHERE user_id = p_user AND remaining > 0 AND expires_at <= now() ORDER BY expires_at, id LOOP
    UPDATE credit_lots SET remaining = 0 WHERE id = lot.id;
    INSERT INTO credit_ledger (user_id, kind, delta, lot_id, balance_after, note)
    VALUES (p_user, 'expire', -lot.remaining, lot.id, credit_total(p_user), 'Credits expired');
  END LOOP;

  -- A new billing cycle: the month the anchor falls in now, and this cycle's monthly credits.
  IF acc.cycle_end IS NULL OR acc.cycle_end <= now() THEN
    months := (extract(year FROM age(now(), acc.cycle_anchor)) * 12 + extract(month FROM age(now(), acc.cycle_anchor)))::integer;
    acc.cycle_start := acc.cycle_anchor + make_interval(months => months);
    acc.cycle_end := acc.cycle_anchor + make_interval(months => months + 1);
    UPDATE credit_accounts SET cycle_start = acc.cycle_start, cycle_end = acc.cycle_end, updated_at = now() WHERE user_id = p_user;
    SELECT monthly_credits INTO monthly FROM credit_plans WHERE id = acc.plan;
    IF monthly > 0 THEN
      INSERT INTO credit_lots (user_id, kind, amount, remaining, granted_at, expires_at, note)
      VALUES (p_user, 'monthly', monthly, monthly, now(), acc.cycle_end, acc.plan || ' plan, this month')
      RETURNING id INTO lot;
      INSERT INTO credit_ledger (user_id, kind, delta, lot_id, balance_after, note)
      VALUES (p_user, 'grant', monthly, lot.id, credit_total(p_user), initcap(acc.plan) || ' plan monthly credits');
    END IF;
  END IF;
  RETURN acc;
END $$;

-- Plan, balance and when things run out, for get_credits and the website.
CREATE FUNCTION credit_status(p_user text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = reelthetic AS $$
DECLARE
  acc credit_accounts := credit_lock(p_user);
BEGIN
  RETURN jsonb_build_object(
    'plan', acc.plan,
    'monthly_credits', (SELECT monthly_credits FROM credit_plans WHERE id = acc.plan),
    'balance', credit_total(p_user),
    'monthly_left', (SELECT coalesce(sum(remaining), 0) FROM credit_lots WHERE user_id = p_user AND kind = 'monthly' AND remaining > 0 AND expires_at > now()),
    'topup_left', (SELECT coalesce(sum(remaining), 0) FROM credit_lots WHERE user_id = p_user AND kind = 'topup' AND remaining > 0 AND expires_at > now()),
    'cycle_end', acc.cycle_end,
    'next_topup_expiry', (SELECT min(expires_at) FROM credit_lots WHERE user_id = p_user AND kind = 'topup' AND remaining > 0 AND expires_at > now())
  );
END $$;

/*
 * Starts an edit and pays for it, all or nothing. The same (user, request_id) returns the edit it already made,
 * without charging again. Returns {ok, edit_id, credits_used, balance, reused} or {ok: false, error, ...}:
 * error is 'too_long', 'bad_duration' or 'insufficient' (with balance and cost). Never takes the balance below zero.
 */
CREATE FUNCTION spend_credits(p_user text, p_request_id text, p_style text, p_video_name text, p_duration numeric)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = reelthetic AS $$
DECLARE
  cost integer := credits_for(p_duration);
  have integer;
  ed edits;
  lot record;
  take integer;
  left_to_take integer;
BEGIN
  PERFORM credit_lock(p_user);

  -- Already paid for: the same request again (a retry, or the model calling twice).
  SELECT * INTO ed FROM edits WHERE user_id = p_user AND request_id = p_request_id;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'reused', true, 'edit_id', ed.id, 'style_id', ed.style_id, 'credits_used', ed.credits,
      'balance', credit_total(p_user), 'preset_until', ed.preset_until);
  END IF;

  IF p_duration IS NULL OR p_duration <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_duration', 'balance', credit_total(p_user));
  END IF;
  IF cost IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_long', 'max_seconds', 180, 'balance', credit_total(p_user));
  END IF;
  have := credit_total(p_user);
  IF have < cost THEN
    RETURN jsonb_build_object('ok', false, 'error', 'insufficient', 'balance', have, 'cost', cost);
  END IF;

  INSERT INTO edits (user_id, request_id, style_id, video_name, duration_s, credits, preset_until)
  VALUES (p_user, p_request_id, p_style, coalesce(p_video_name, ''), p_duration, cost, now() + interval '48 hours')
  RETURNING * INTO ed;

  -- Monthly credits first, then top-ups that expire soonest.
  left_to_take := cost;
  FOR lot IN
    SELECT id, remaining FROM credit_lots
    WHERE user_id = p_user AND remaining > 0 AND expires_at > now()
    ORDER BY (kind = 'monthly') DESC, expires_at, granted_at, id
    FOR UPDATE
  LOOP
    EXIT WHEN left_to_take = 0;
    take := least(lot.remaining, left_to_take);
    UPDATE credit_lots SET remaining = remaining - take WHERE id = lot.id;
    left_to_take := left_to_take - take;
    INSERT INTO credit_ledger (user_id, kind, delta, lot_id, edit_id, balance_after, note)
    VALUES (p_user, 'spend', -take, lot.id, ed.id, credit_total(p_user), 'Edit in ' || p_style);
  END LOOP;
  IF left_to_take <> 0 THEN
    RAISE EXCEPTION 'credit lots changed while spending' USING ERRCODE = 'serialization_failure';
  END IF;

  RETURN jsonb_build_object('ok', true, 'reused', false, 'edit_id', ed.id, 'style_id', ed.style_id, 'credits_used', cost,
    'balance', credit_total(p_user), 'preset_until', ed.preset_until);
END $$;

-- Adds credits by hand (testing, support, and later payments). Top-ups last 12 months; monthly last to the cycle's end.
CREATE FUNCTION grant_credits(p_user text, p_amount integer, p_kind text, p_note text DEFAULT '')
RETURNS jsonb
LANGUAGE plpgsql SET search_path = reelthetic AS $$
DECLARE
  acc credit_accounts := credit_lock(p_user);
  lot_id uuid;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 10000 THEN RAISE EXCEPTION 'amount must be 1 to 10000'; END IF;
  IF p_kind NOT IN ('monthly', 'topup') THEN RAISE EXCEPTION 'kind must be monthly or topup'; END IF;
  INSERT INTO credit_lots (user_id, kind, amount, remaining, expires_at, note)
  VALUES (p_user, p_kind, p_amount, p_amount, CASE WHEN p_kind = 'topup' THEN now() + interval '12 months' ELSE acc.cycle_end END, coalesce(p_note, ''))
  RETURNING id INTO lot_id;
  INSERT INTO credit_ledger (user_id, kind, delta, lot_id, balance_after, note)
  VALUES (p_user, 'grant', p_amount, lot_id, credit_total(p_user), coalesce(nullif(p_note, ''), initcap(p_kind) || ' credits'));
  RETURN credit_status(p_user);
END $$;

-- Puts an edit's credits back on the lots they came from (unless those have expired since), once.
CREATE FUNCTION refund_edit(p_edit uuid, p_note text DEFAULT '')
RETURNS jsonb
LANGUAGE plpgsql SET search_path = reelthetic AS $$
DECLARE
  ed edits;
  sp record;
  back integer := 0;
BEGIN
  SELECT * INTO ed FROM edits WHERE id = p_edit;
  IF NOT FOUND THEN RAISE EXCEPTION 'no such edit'; END IF;
  PERFORM credit_lock(ed.user_id);
  SELECT * INTO ed FROM edits WHERE id = p_edit FOR UPDATE;
  IF ed.status = 'refunded' THEN RETURN jsonb_build_object('ok', false, 'error', 'already_refunded'); END IF;
  FOR sp IN SELECT lot_id, -delta AS n FROM credit_ledger WHERE edit_id = p_edit AND kind = 'spend' AND lot_id IS NOT NULL LOOP
    UPDATE credit_lots SET remaining = remaining + sp.n WHERE id = sp.lot_id AND expires_at > now();
    IF FOUND THEN
      back := back + sp.n;
      INSERT INTO credit_ledger (user_id, kind, delta, lot_id, edit_id, balance_after, note)
      VALUES (ed.user_id, 'refund', sp.n, sp.lot_id, p_edit, credit_total(ed.user_id), coalesce(nullif(p_note, ''), 'Refund'));
    END IF;
  END LOOP;
  UPDATE edits SET status = 'refunded' WHERE id = p_edit;
  RETURN jsonb_build_object('ok', true, 'refunded', back, 'balance', credit_total(ed.user_id));
END $$;

-- Nobody but the server (the table owner) may run these: not the website's roles, not anyone with a token.
REVOKE ALL ON FUNCTION credits_for(numeric), credit_total(text), credit_lock(text), credit_status(text),
  spend_credits(text, text, text, text, numeric), grant_credits(text, integer, text, text), refund_edit(uuid, text)
  FROM PUBLIC, anon, authenticated;

-- Row level security: signed-in users read their own rows, and nothing else.
CREATE FUNCTION my_user_id() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = reelthetic AS $$
  SELECT id FROM users WHERE auth_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION my_user_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION my_user_id() TO authenticated;

ALTER TABLE credit_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE edits ENABLE ROW LEVEL SECURITY;

CREATE POLICY plans_read ON credit_plans FOR SELECT TO authenticated USING (true);
CREATE POLICY own_account ON credit_accounts FOR SELECT TO authenticated USING (user_id = my_user_id());
CREATE POLICY own_lots ON credit_lots FOR SELECT TO authenticated USING (user_id = my_user_id());
CREATE POLICY own_ledger ON credit_ledger FOR SELECT TO authenticated USING (user_id = my_user_id());
CREATE POLICY own_edits ON edits FOR SELECT TO authenticated USING (user_id = my_user_id());

GRANT USAGE ON SCHEMA reelthetic TO authenticated;
REVOKE ALL ON credit_plans, credit_accounts, credit_lots, credit_ledger, edits FROM PUBLIC, anon, authenticated;
GRANT SELECT ON credit_plans, credit_accounts, credit_lots, credit_ledger, edits TO authenticated;
