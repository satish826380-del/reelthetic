/**
 * GET /api/engines/<token>: the engine of a script-based style, for Claude's sandbox. The token comes from
 * start_edit or get_style_preset and is signed for one paid edit; no session. GET /api/engines/check gives the
 * code start_edit wants first, as proof that the sandbox can reach this site.
 */
import { handle } from '../../../../../server/auth.ts';
import { networkCode, openEngine } from '../../../../../server/engines.ts';
import { clientIp, limit } from '../../../../../server/ratelimit.ts';

export const runtime = 'nodejs';

const PRIVATE = { 'Cache-Control': 'private, no-store' };

export const GET = handle(async (request: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  if (token === 'check') return new Response(networkCode(), { headers: { ...PRIVATE, 'Content-Type': 'text/plain' } });
  await limit(`engine:${clientIp(request)}`, 60, 3600);
  const { file_name, archive } = await openEngine(token);
  return new Response(new Uint8Array(archive), {
    headers: { ...PRIVATE, 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${file_name}"` },
  });
});
