/**
 * GET /api/styles: every editing style (newest version of each preset), for the style picker and the dashboard.
 * Names, descriptions and previews only, never a preset. With credits on, each style also says `access`:
 * "basic", "unlocked" (premium, this user has it) or "premium" (locked).
 */
import { handle, requireUser } from '../../../../server/auth.ts';
import { creditsEnabled, styleLevels, unlockedStyles } from '../../../../server/credits.ts';
import { listStyles } from '../../../../server/styles.ts';

export const runtime = 'nodejs';

export const GET = handle(async (request: Request) => {
  const user = await requireUser(request);
  if (!creditsEnabled()) return Response.json({ styles: await listStyles() }, { headers: { 'Cache-Control': 'no-store' } });
  const [styles, levels, unlocked] = await Promise.all([listStyles(), styleLevels(), unlockedStyles(user.id)]);
  return Response.json(
    {
      styles: styles.map((s) => ({
        ...s,
        access: levels.get(s.style_id) !== 'premium' ? 'basic' : unlocked.includes(s.style_id) ? 'unlocked' : 'premium',
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
});
