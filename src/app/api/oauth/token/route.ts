/** POST /api/oauth/token: authorization_code (with PKCE) and refresh_token grants. */
import { preflight, withCors } from '../../../../../server/cors.ts';
import { oauthErrorResponse, tokenRequest } from '../../../../../server/oauth.ts';
import { limit } from '../../../../../server/ratelimit.ts';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

export async function POST(request: Request) {
  try {
    limit(`token:${request.headers.get('x-forwarded-for') ?? 'local'}`, 60, 60);
    const type = request.headers.get('content-type') ?? '';
    const form = type.includes('application/json')
      ? new URLSearchParams(Object.entries((await request.json().catch(() => ({}))) as Record<string, string>))
      : new URLSearchParams(await request.text());
    return withCors(Response.json(await tokenRequest(form), { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } }));
  } catch (e) {
    console.warn('[token] failed:', e instanceof Error ? e.message : e);
    return withCors(oauthErrorResponse(e));
  }
}
