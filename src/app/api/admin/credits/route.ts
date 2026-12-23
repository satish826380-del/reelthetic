/**
 * POST /api/admin/credits: your own tool for granting credits and unlocks by hand, until there is a payment gateway.
 * Server only. It needs:
 *   - CREDITS_ENABLED=true and ADMIN_SECRET (at least 32 characters) in the Vercel environment;
 *   - the header `Authorization: Bearer <ADMIN_SECRET>` on every request.
 * Without both, it answers 404 as if it didn't exist.
 *
 * The body is JSON with an `action` and its fields. Every action that is about a user takes their `email`
 * (they must have signed in to Reelthetic once). Actions:
 *   status          { email }                          plan, balance, unlocks and the last 20 ledger rows
 *   grant           { email, amount, kind?, note? }    adds credits; kind "topup" (default, 12 months) or "monthly"
 *   topup           { email, note? }                   the Rs 99 top-up: 15 credits for 12 months
 *   set_plan        { email, plan }                    "free", "creator" or "pro"; starts a new billing cycle now
 *   unlock_style    { email, style_id, note? }         one premium style, forever
 *   unlock_bundle   { email, note? }                   every premium style forever, those added later too
 *   set_style_level { style_id, level }                "basic" or "premium"
 *   list_users      { query?, limit? }                 users (newest first), with plan, balance, edits and unlocks
 *   list_styles     {}                                 every style with its level (basic or premium)
 *   list_refunds    {}                                 refund requests waiting for you
 *   refund          { edit_id, note? }                 gives an edit's credits back (once)
 *   deny_refund     { edit_id }                        says no; the credits stay spent
 */
import { timingSafeEqual } from 'node:crypto';
import { HttpError, handle } from '../../../../../server/auth.ts';
import {
  creditHistory, creditStatus, creditsEnabled, denyRefund, grantCredits, pendingRefunds, PRICING, refundEdit, setPlan, setStyleLevel, styleLevels,
  unlockBundle, unlockedStyles, unlockStyle,
} from '../../../../../server/credits.ts';
import { all, one } from '../../../../../server/db/index.ts';
import { readJson } from '../../../../../server/body.ts';
import { clientIp, limit } from '../../../../../server/ratelimit.ts';
import { listStyles, styleExists } from '../../../../../server/styles.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** True when the request carries the admin secret. Compared in constant time, so timing reveals nothing. */
function isAdmin(request: Request) {
  const secret = process.env.ADMIN_SECRET ?? '';
  if (secret.length < 32) return false;
  const got = Buffer.from((request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
  const want = Buffer.from(secret);
  return got.length === want.length && timingSafeEqual(got, want);
}

type Body = Record<string, unknown>;
const str = (b: Body, key: string) => {
  const v = b[key];
  if (typeof v !== 'string' || !v.trim()) throw new HttpError(400, `"${key}" is missing.`);
  return v.trim();
};
const note = (b: Body) => (typeof b.note === 'string' ? b.note.slice(0, 200) : '');

/** The user with this email, or a 404 telling you they need to sign in once. */
async function userId(b: Body) {
  const email = str(b, 'email').toLowerCase();
  const u = await one<{ id: string }>('SELECT id FROM users WHERE email = ?', email);
  if (!u) throw new HttpError(404, `No Reelthetic account for ${email}. They need to sign in once first.`);
  return u.id;
}

async function styleId(b: Body) {
  const id = str(b, 'style_id');
  if (!(await styleExists(id))) throw new HttpError(404, `No style "${id}".`);
  return id;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const editId = (b: Body) => {
  const id = str(b, 'edit_id');
  if (!UUID.test(id)) throw new HttpError(400, '"edit_id" is not an edit id.');
  return id;
};

/** What a user has now: shown after every change, so you can see it worked. */
const summary = async (uid: string) => ({ ...(await creditStatus(uid)), unlocked_styles: await unlockedStyles(uid) });

export const POST = handle(async (request: Request) => {
  if (!creditsEnabled()) throw new HttpError(404, 'Not found.');
  // Few calls a minute, counted before the secret check, so the secret can't be guessed by trying many. Counted
  // per address, so a stranger trying can't lock you out.
  await limit(`admin:${clientIp(request)}`, 30, 60);
  if (!isAdmin(request)) throw new HttpError(404, 'Not found.');

  const b: Body = await readJson(request);
  const action = typeof b.action === 'string' ? b.action : '';

  switch (action) {
    case 'status': {
      const uid = await userId(b);
      return Response.json({ ...(await summary(uid)), history: await creditHistory(uid, 20) });
    }
    case 'grant': {
      const uid = await userId(b);
      const amount = Number(b.amount);
      if (!Number.isInteger(amount) || amount < 1 || amount > 10000) throw new HttpError(400, '"amount" must be a whole number from 1 to 10000.');
      const kind = b.kind === 'monthly' ? 'monthly' : 'topup';
      await grantCredits(uid, amount, kind, note(b) || 'Granted by admin');
      return Response.json(await summary(uid));
    }
    case 'topup': {
      const uid = await userId(b);
      await grantCredits(uid, PRICING.topup.credits, 'topup', note(b) || `Top-up (Rs ${PRICING.topup.price_inr})`);
      return Response.json(await summary(uid));
    }
    case 'set_plan': {
      const uid = await userId(b);
      const plan = str(b, 'plan');
      if (!PRICING.plans.some((p) => p.id === plan)) throw new HttpError(400, '"plan" must be free, creator or pro.');
      await setPlan(uid, plan);
      return Response.json(await summary(uid));
    }
    case 'unlock_style': {
      const uid = await userId(b);
      await unlockStyle(uid, await styleId(b), 'gift', note(b));
      return Response.json(await summary(uid));
    }
    case 'unlock_bundle': {
      const uid = await userId(b);
      const added = await unlockBundle(uid, note(b));
      return Response.json({ added, ...(await summary(uid)) });
    }
    case 'set_style_level': {
      const id = await styleId(b);
      const level = b.level === 'premium' ? 'premium' : b.level === 'basic' ? 'basic' : null;
      if (!level) throw new HttpError(400, '"level" must be basic or premium.');
      await setStyleLevel(id, level);
      return Response.json({ style_id: id, level });
    }
    case 'list_users': {
      // Search by email or name; newest accounts first. A user who never opened the dashboard has no credit
      // account yet: they show as the free plan with 0 credits until they do.
      const q = typeof b.query === 'string' ? b.query.trim().toLowerCase().slice(0, 100) : '';
      const n = Math.min(Math.max(Number(b.limit) || 100, 1), 500);
      const users = await all(
        `SELECT u.email, u.name, u.created_at, coalesce(a.plan, 'free') AS plan, credit_total(u.id) AS balance,
           (SELECT count(*)::int FROM edits e WHERE e.user_id = u.id) AS edits,
           (SELECT coalesce(array_agg(s.style_id ORDER BY s.style_id), '{}') FROM style_unlocks s WHERE s.user_id = u.id) AS unlocked
         FROM users u LEFT JOIN credit_accounts a ON a.user_id = u.id
         WHERE ? = '' OR lower(u.email) LIKE '%' || ? || '%' OR lower(u.name) LIKE '%' || ? || '%'
         ORDER BY u.created_at DESC LIMIT ?`,
        q, q, q, n,
      );
      const total = (await one<{ n: number }>('SELECT count(*)::int AS n FROM users'))!.n;
      return Response.json({ users, total, plans: PRICING.plans });
    }
    case 'list_styles': {
      const [styles, levels] = await Promise.all([listStyles(), styleLevels()]);
      return Response.json({ styles: styles.map((s) => ({ style_id: s.style_id, name: s.name, level: levels.get(s.style_id) ?? 'basic' })) });
    }
    case 'list_refunds':
      return Response.json({ refunds: await pendingRefunds() });
    case 'refund': {
      const id = editId(b);
      const exists = await one('SELECT 1 FROM edits WHERE id = ?', id);
      if (!exists) throw new HttpError(404, 'No such edit.');
      return Response.json(await refundEdit(id, note(b) || 'Refund approved'));
    }
    case 'deny_refund':
      return Response.json({ ok: await denyRefund(editId(b)) });
    default:
      throw new HttpError(400, 'Unknown "action". See the comment at the top of src/app/api/admin/credits/route.ts.');
  }
});
