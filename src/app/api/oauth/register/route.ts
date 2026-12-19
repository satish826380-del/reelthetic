/** POST /api/oauth/register: dynamic client registration (RFC 7591) for public clients. */
import { preflight, withCors } from '../../../../../server/cors.ts';
import { oauthErrorResponse, registerClient } from '../../../../../server/oauth.ts';
import { limit } from '../../../../../server/ratelimit.ts';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

export async function POST(request: Request) {
  try {
    limit(`register:${request.headers.get('x-forwarded-for') ?? 'local'}`, 20, 3600);
    const body = await request.json().catch(() => null);
    return withCors(Response.json(await registerClient(body), { status: 201, headers: { 'Cache-Control': 'no-store' } }));
  } catch (e) {
    return withCors(oauthErrorResponse(e));
  }
}
