/**
 * GET /api/styles: every editing style (newest version of each preset), for the style picker and the dashboard.
 * Names, descriptions and previews only, never a preset. With credits on, each style also says `access`:
 * "basic", "unlocked" (premium, this user has it or their plan includes it) or "premium" (locked).
 */
import { handle, requireUser } from '../../../../server/auth.ts';
import { creditsEnabled, styleAccess } from '../../../../server/credits.ts';
import { listStyles } from '../../../../server/styles.ts';

export const runtime = 'nodejs';

export const GET = handle(async (request: Request) => {
  const user = await requireUser(request);
  if (!creditsEnabled()) return Response.json({ styles: await listStyles() }, { headers: { 'Cache-Control': 'no-store' } });
  const [styles, access] = await Promise.all([listStyles(), styleAccess(user.id)]);
  return Response.json({ styles: styles.map((s) => ({ ...s, access: access(s.style_id) })) }, { headers: { 'Cache-Control': 'no-store' } });
});
