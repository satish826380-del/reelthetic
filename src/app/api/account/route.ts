/**
 * GET /api/account: the signed-in user's account for the dashboard: plan, balance, unlocked styles, the last 50
 * credit changes, recent edits, the referral link (when bonuses are on), prices, and the connector address to
 * add in Claude. Only their own data: the user comes from the session cookie, never from the request.
 */
import { handle, requireUser } from '../../../../server/auth.ts';
import {
  bonusClaimed, bonusEnabled, creditHistory, creditsEnabled, creditStatus, PRICING, recentEdits, referralInfo, REFUND_DAYS, unlockedStyles,
} from '../../../../server/credits.ts';
import { publicOrigin } from '../../../../server/oauth.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Where the site is live. Claude connects from the internet, so a copy running on this computer shows this address. */
const LIVE_ORIGIN = 'https://reelthetic.vercel.app';
const isLocal = (origin: string) => /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(new URL(origin).hostname);

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } };

export const GET = handle(async (request: Request) => {
  const user = await requireUser(request);
  const origin = publicOrigin(request);
  const mcp_url = `${isLocal(origin) ? LIVE_ORIGIN : origin}/api/mcp`;
  // Before credits are switched on there is nothing to show but how to connect Claude.
  if (!creditsEnabled()) return Response.json({ credits: false, mcp_url, pricing: PRICING }, NO_STORE);

  const bonus = bonusEnabled();
  const [status, unlocked, history, edits, claimed, referral] = await Promise.all([
    creditStatus(user.id),
    unlockedStyles(user.id),
    creditHistory(user.id, 50),
    recentEdits(user.id, 20),
    bonus ? bonusClaimed(user.id) : Promise.resolve(true),
    bonus ? referralInfo(user.id) : Promise.resolve(null),
  ]);
  return Response.json(
    {
      credits: true,
      ...status,
      unlocked_styles: unlocked,
      history,
      edits,
      refund_days: REFUND_DAYS,
      // bonus_claimed false tells the dashboard to claim the sign-up bonus once (POST /api/account/welcome).
      bonus_claimed: claimed,
      referral: referral && { ...referral, link: `${origin}/signup?ref=${referral.code}` },
      pricing: PRICING,
      mcp_url,
    },
    NO_STORE,
  );
});
