/** POST /api/oauth/revoke: revokes an access or refresh token (RFC 7009). 200 whether or not the token existed. */
import { preflight, withCors } from '../../../../../server/cors.ts';
import { readText } from '../../../../../server/body.ts';
import { oauthErrorResponse, revoke } from '../../../../../server/oauth.ts';
import { clientIp, limit } from '../../../../../server/ratelimit.ts';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

export async function POST(request: Request) {
  try {
    await limit(`revoke:${clientIp(request)}`, 300, 60);
    const t = new URLSearchParams(await readText(request)).get('token');
    if (t) await revoke(t);
    return withCors(new Response(null, { status: 200 }));
  } catch (e) {
    return withCors(oauthErrorResponse(e));
  }
}
