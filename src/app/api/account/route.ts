/**
 * GET /api/account: the signed-in user's credits for the dashboard: plan, balance, unlocked styles, the last 50
 * credit changes, prices, and the connector address to add in Claude. Only their own data: the user comes from
 * the session cookie, never from the request.
 */
import { handle, requireUser } from '../../../../server/auth.ts';
import { creditHistory, creditsEnabled, creditStatus, PRICING, unlockedStyles } from '../../../../server/credits.ts';
import { publicOrigin } from '../../../../server/oauth.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async (request: Request) => {
  const user = await requireUser(request);
  const mcp_url = `${publicOrigin(request)}/api/mcp`;
  // Before credits are switched on there is nothing to show but how to connect Claude.
  if (!creditsEnabled()) return Response.json({ credits: false, mcp_url, pricing: PRICING }, { headers: { 'Cache-Control': 'no-store' } });
  const [status, unlocked, history] = await Promise.all([creditStatus(user.id), unlockedStyles(user.id), creditHistory(user.id, 50)]);
  return Response.json(
    { credits: true, ...status, unlocked_styles: unlocked, history, pricing: PRICING, mcp_url },
    { headers: { 'Cache-Control': 'no-store' } },
  );
});
