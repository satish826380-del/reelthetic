/** POST /api/oauth/revoke: revokes an access or refresh token (RFC 7009). Always 200. */
import { preflight, withCors } from '../../../../../server/cors.ts';
import { revoke } from '../../../../../server/oauth.ts';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

export async function POST(request: Request) {
  const t = new URLSearchParams(await request.text()).get('token');
  if (t) await revoke(t);
  return withCors(new Response(null, { status: 200 }));
}
