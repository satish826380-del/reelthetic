/** POST /api/oauth/register: dynamic client registration (RFC 7591) for public clients. */
import { preflight, withCors } from '../../../../../server/cors.ts';
import { oauthErrorResponse, registerClient } from '../../../../../server/oauth.ts';
import { readJson } from '../../../../../server/body.ts';
import { clientIp, limit } from '../../../../../server/ratelimit.ts';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

export async function POST(request: Request) {
  try {
    // Everyone's Claude registers from Anthropic's few addresses, so this can't be tight.
    await limit(`register:${clientIp(request)}`, 100, 3600);
    return withCors(Response.json(await registerClient(await readJson(request)), { status: 201, headers: { 'Cache-Control': 'no-store' } }));
  } catch (e) {
    return withCors(oauthErrorResponse(e));
  }
}
