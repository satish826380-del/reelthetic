/** POST /api/oauth/token: authorization_code (with PKCE) and refresh_token grants. */
import { preflight, withCors } from '../../../../../server/cors.ts';
import { oauthErrorResponse, tokenRequest } from '../../../../../server/oauth.ts';
import { readJson, readText } from '../../../../../server/body.ts';
import { clientIp, limit } from '../../../../../server/ratelimit.ts';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

export async function POST(request: Request) {
  try {
    // Everyone's Claude asks from Anthropic's few addresses, so this can't be tight.
    await limit(`token:${clientIp(request)}`, 300, 60);
    const type = request.headers.get('content-type') ?? '';
    const form = type.includes('application/json')
      ? new URLSearchParams(Object.entries((await readJson(request)) as Record<string, string>))
      : new URLSearchParams(await readText(request));
    return withCors(Response.json(await tokenRequest(form), { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } }));
  } catch (e) {
    console.warn('[token] failed:', e instanceof Error ? e.message : e);
    return withCors(oauthErrorResponse(e));
  }
}
