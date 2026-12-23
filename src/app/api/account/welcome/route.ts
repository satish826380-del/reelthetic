/**
 * POST /api/account/welcome { ref? }: gives the signed-in user their sign-up bonus, once, plus referral credits
 * when `ref` is a friend's code (see migration 007 for the rules). The dashboard calls this when the account
 * says bonus_claimed: false. Asking again changes nothing.
 */
import { HttpError, handle, requireUser } from '../../../../../server/auth.ts';
import { readJson } from '../../../../../server/body.ts';
import { bonusEnabled, claimSignupBonus } from '../../../../../server/credits.ts';
import { limit } from '../../../../../server/ratelimit.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = handle(async (request: Request) => {
  if (!bonusEnabled()) throw new HttpError(404, 'Not found.');
  const user = await requireUser(request);
  await limit(`welcome:${user.id}`, 10, 3600);
  const b = await readJson(request);
  const ref = typeof b.ref === 'string' && /^[A-Za-z2-9]{8}$/.test(b.ref.trim()) ? b.ref.trim() : null;
  return Response.json(await claimSignupBonus(user.id, ref));
});
