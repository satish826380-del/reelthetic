/**
 * Credits: thin wrappers around the Postgres functions in migrations/005_credits.sql, which do the work (locking,
 * monthly resets, expiries, the ledger) in one transaction each. Only the server calls these, always with the
 * signed-in user's id, never one sent by a client or the model.
 */
import { all, one } from './db/index.ts';

/**
 * Feature flag. Credits, unlocks, the new connector tools and the admin endpoint are on only when the Vercel
 * environment variable CREDITS_ENABLED is "true". Off (the default), the connector works exactly as before
 * and nothing here touches the database, so it is safe to deploy before the migrations are applied.
 */
export const creditsEnabled = () => process.env.CREDITS_ENABLED === 'true';

/** Prices, in rupees, for the pricing page and messages. Plan credits live in the credit_plans table. */
export const PRICING = {
  // every_style: Premium styles are included for as long as the account is on the plan.
  plans: [
    { id: 'free', name: 'Free', price_inr: 0, monthly_credits: 3, every_style: false },
    { id: 'creator', name: 'Creator', price_inr: 199, monthly_credits: 40, every_style: true },
    { id: 'pro', name: 'Pro', price_inr: 499, monthly_credits: 120, every_style: true },
  ],
  topup: { price_inr: 99, credits: 15, valid_months: 12 },
  // Premium styles: one style forever, or every one forever, including those added later.
  unlock: { single_inr: 199, bundle_inr: 1999 },
  // Bonus top-up credits (12 months): on sign-up, and for both people when a friend joins with a referral link.
  // A referrer is rewarded for at most `referral_cap` friends.
  bonus: { signup: 2, referral: 3, referral_cap: 10 },
} as const;

/**
 * Feature flag for the sign-up and referral bonuses (migration 007). Off unless the Vercel environment variable
 * BONUS_CREDITS_ENABLED is "true", and only together with CREDITS_ENABLED.
 */
export const bonusEnabled = () => creditsEnabled() && process.env.BONUS_CREDITS_ENABLED === 'true';

export const MAX_SECONDS = 180;
export const SECONDS_PER_CREDIT = 30;

/** Credits a video costs: one per started 30 s. Null when it is empty or longer than 3 minutes. */
export function creditsFor(seconds: number): number | null {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_SECONDS) return null;
  return Math.ceil(seconds / SECONDS_PER_CREDIT);
}

export interface CreditStatus {
  plan: string;
  monthly_credits: number;
  balance: number;
  monthly_left: number;
  topup_left: number;
  cycle_end: string;
  next_topup_expiry: string | null;
}

export type SpendResult =
  | { ok: true; reused: boolean; edit_id: string; style_id: string; credits_used: number; balance: number; preset_until: string }
  | { ok: false; error: 'insufficient'; balance: number; cost: number }
  | { ok: false; error: 'too_long'; balance: number; max_seconds: number }
  | { ok: false; error: 'bad_duration'; balance: number };

/** Runs one credit function. A lock conflict the database asks to retry is retried a few times. */
async function call<T>(text: string, ...params: (string | number | null)[]): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const row = await one<{ r: T }>(text, ...params);
      return row!.r;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if ((code === '40001' || code === '40P01') && attempt < 3) continue;
      throw e;
    }
  }
}

export const creditStatus = (userId: string) => call<CreditStatus>('SELECT credit_status(?) AS r', userId);

/** Starts and pays for an edit. The same request id returns the same edit without charging again. */
export const spendCredits = (userId: string, edit: { requestId: string; styleId: string; videoName: string; durationS: number }) =>
  call<SpendResult>('SELECT spend_credits(?, ?, ?, ?, ?) AS r', userId, edit.requestId, edit.styleId, edit.videoName, edit.durationS);

/** Adds credits by hand: testing and support for now, payments later. */
export const grantCredits = (userId: string, amount: number, kind: 'monthly' | 'topup', note = '') =>
  call<CreditStatus>('SELECT grant_credits(?, ?, ?, ?) AS r', userId, amount, kind, note);

export const refundEdit = (editId: string, note = '') => call<{ ok: boolean; refunded?: number; balance?: number; error?: string }>('SELECT refund_edit(?, ?) AS r', editId, note);

export interface EditRow {
  id: string;
  user_id: string;
  request_id: string;
  style_id: string;
  video_name: string;
  duration_s: string;
  credits: number;
  status: 'active' | 'failed' | 'refunded' | 'refund_denied';
  preset_until: Date;
  failure_reason: string | null;
  refund_requested_at: Date | null;
  created_at: Date;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One of the user's edits, or null: someone else's edit looks the same as one that doesn't exist. */
export async function ownEdit(userId: string, editId: string): Promise<EditRow | null> {
  if (!UUID.test(editId)) return null;
  return (await one<EditRow>('SELECT * FROM edits WHERE id = ? AND user_id = ?', editId, userId)) ?? null;
}

/**
 * Marks an edit as failed and asks for its credits back, for the owner to review (refund_edit pays it).
 * Asking again updates the reason and keeps the first request time. Null when the edit isn't the user's.
 */
export async function requestRefund(userId: string, editId: string, reason: string): Promise<EditRow | null> {
  if (!UUID.test(editId)) return null;
  return (await one<EditRow>(
    // A refunded or already-reviewed edit keeps its status; only active or failed edits become (again) a request.
    `UPDATE edits SET status = CASE WHEN status IN ('active', 'failed') THEN 'failed' ELSE status END, failure_reason = ?,
       refund_requested_at = coalesce(refund_requested_at, now())
     WHERE id = ? AND user_id = ? RETURNING *`,
    reason, editId, userId,
  )) ?? null;
}

// ---------------------------------------------------------------------------------------------------------------
// Style access: basic styles are for everyone. Premium ones need a plan that includes every style, the bundle, or an unlock
// (see migrations/006_style_access.sql), which stays when the plan ends.

export type StyleLevel = 'basic' | 'premium';

export type StyleAccess = 'basic' | 'unlocked' | 'premium';

/** Does this plan include every style, Premium ones too? */
export const planHasEveryStyle = (plan: string | undefined) => PRICING.plans.some((p) => p.id === plan && p.every_style);

/**
 * May this user use every style, those added later too? Through their plan, or through the bundle: one unlock with
 * source 'bundle' stands for all of them. An account without a credits row yet is on the free plan.
 */
export async function hasEveryStyle(userId: string): Promise<boolean> {
  // Two plain queries on purpose: asked as one, about 1 in 25 answers never came back through Supabase's pooler.
  const [account, bundle] = await Promise.all([
    one<{ plan: string }>('SELECT plan FROM credit_accounts WHERE user_id = ?', userId),
    one<{ ok: boolean }>("SELECT EXISTS (SELECT 1 FROM style_unlocks WHERE user_id = ? AND source = 'bundle') AS ok", userId),
  ]);
  return bundle!.ok || planHasEveryStyle(account?.plan);
}

/** May this user edit in this style? */
export async function styleAllowed(userId: string, styleId: string): Promise<boolean> {
  const [own, every] = await Promise.all([
    one<{ ok: boolean }>('SELECT style_allowed(?, ?) AS ok', userId, styleId),
    hasEveryStyle(userId),
  ]);
  return every || own!.ok;
}

/** What this user may do with each style: "basic" (everyone), "unlocked" (Premium, theirs to use) or "premium" (locked). */
export async function styleAccess(userId: string): Promise<(styleId: string) => StyleAccess> {
  const [levels, unlocked, every] = await Promise.all([styleLevels(), unlockedStyles(userId), hasEveryStyle(userId)]);
  return (id) => (levels.get(id) !== 'premium' ? 'basic' : every || unlocked.includes(id) ? 'unlocked' : 'premium');
}

/** Every style's level that isn't basic, as a map (a style missing from it is basic). */
export async function styleLevels(): Promise<Map<string, StyleLevel>> {
  const rows = await all<{ style_id: string; level: StyleLevel }>('SELECT style_id, level FROM style_access');
  return new Map(rows.map((r) => [r.style_id, r.level]));
}

/** The style ids this user unlocked. */
export async function unlockedStyles(userId: string): Promise<string[]> {
  return (await all<{ style_id: string }>('SELECT style_id FROM style_unlocks WHERE user_id = ? ORDER BY created_at', userId)).map((r) => r.style_id);
}

/** Makes a style basic or premium. */
export async function setStyleLevel(styleId: string, level: StyleLevel) {
  await one(
    `INSERT INTO style_access (style_id, level) VALUES (?, ?)
     ON CONFLICT (style_id) DO UPDATE SET level = excluded.level, updated_at = now()`,
    styleId, level,
  );
}

/** Unlocks one style forever. Unlocking it again changes nothing. */
export async function unlockStyle(userId: string, styleId: string, source: 'single' | 'gift', note = '') {
  await one(
    'INSERT INTO style_unlocks (user_id, style_id, source, note) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, style_id) DO NOTHING',
    userId, styleId, source, note,
  );
}

/**
 * The bundle: every premium style forever, those added later too (see hasEveryStyle). Writes one row for each style
 * that is premium now; ones the user already had become part of the bundle. Returns the styles it changed.
 */
export async function unlockBundle(userId: string, note = ''): Promise<string[]> {
  return (await all<{ style_id: string }>(
    `INSERT INTO style_unlocks (user_id, style_id, source, note)
     SELECT ?, style_id, 'bundle', ? FROM style_access WHERE level = 'premium'
     ON CONFLICT (user_id, style_id) DO UPDATE SET source = 'bundle' WHERE style_unlocks.source <> 'bundle'
     RETURNING style_id`,
    userId, note,
  )).map((r) => r.style_id);
}

/** Moves a user to another plan (new billing cycle from now; top-ups untouched). */
export const setPlan = (userId: string, plan: string) => call<CreditStatus>('SELECT set_plan(?, ?) AS r', userId, plan);

// ---------------------------------------------------------------------------------------------------------------
// For the admin endpoint and (later) the website.

/** A user's newest ledger rows: every grant, spend, refund and expiry. */
export const creditHistory = (userId: string, limit = 50) =>
  all<{ at: Date; kind: string; delta: number; balance_after: number; note: string; edit_id: string | null }>(
    'SELECT at, kind, delta, balance_after, note, edit_id FROM credit_ledger WHERE user_id = ? ORDER BY at DESC, id DESC LIMIT ?',
    userId, Math.min(Math.max(limit, 1), 500),
  );

/** Refund requests waiting for a decision, oldest first. */
export const pendingRefunds = () =>
  all<EditRow & { email: string }>(
    `SELECT e.*, u.email FROM edits e JOIN users u ON u.id = e.user_id
     WHERE e.status = 'failed' AND e.refund_requested_at IS NOT NULL ORDER BY e.refund_requested_at`,
  );

/** Says no to a refund request. The credits stay spent. */
export async function denyRefund(editId: string): Promise<boolean> {
  return !!(await one(`UPDATE edits SET status = 'refund_denied' WHERE id = ? AND status = 'failed' RETURNING id`, editId));
}

// ---------------------------------------------------------------------------------------------------------------
// The dashboard: recent edits and refund requests, sign-up and referral bonuses.

/** Days after an edit during which its owner can ask for a refund from the dashboard. */
export const REFUND_DAYS = 7;

/** The user's newest edits, for the dashboard. */
export const recentEdits = (userId: string, limit = 20) =>
  all<Pick<EditRow, 'id' | 'style_id' | 'video_name' | 'duration_s' | 'credits' | 'status' | 'refund_requested_at' | 'created_at'>>(
    `SELECT id, style_id, video_name, duration_s, credits, status, refund_requested_at, created_at
     FROM edits WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
    userId, Math.min(Math.max(limit, 1), 100),
  );

/** Has this account claimed its sign-up bonus? */
export async function bonusClaimed(userId: string): Promise<boolean> {
  return !!(await one('SELECT 1 FROM signup_bonuses WHERE user_id = ?', userId));
}

/** Gives the sign-up bonus once (and referral credits when `ref` is a friend's code). See migration 007. */
export const claimSignupBonus = (userId: string, ref: string | null) =>
  call<{ ok: boolean; welcome?: number; referral?: number; error?: string }>(
    'SELECT claim_signup_bonus(?, ?, ?, ?, ?) AS r',
    userId, ref, PRICING.bonus.signup, PRICING.bonus.referral, PRICING.bonus.referral_cap,
  );

/** The user's referral code (made on first use) and how many friends joined with it. */
export async function referralInfo(userId: string) {
  const code = (await one<{ c: string }>('SELECT referral_code(?) AS c', userId))!.c;
  const joined = (await one<{ n: number }>('SELECT count(*)::int AS n FROM signup_bonuses WHERE referred_by = ?', userId))!.n;
  return { code, joined };
}
