/**
 * The MCP endpoint (Streamable HTTP, stateless, JSON responses). Needs an OAuth bearer token from this
 * app's authorization server; without one it answers 401 with a pointer to the protected-resource
 * metadata, which is how Claude finds where to sign in.
 */
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { CORS, preflight, withCors } from '../../../../server/cors.ts';
import { buildServer } from '../../../../server/mcp/server.ts';
import { publicOrigin, resourceUrl, SCOPE, sweep, verifyAccessToken } from '../../../../server/oauth.ts';
import { sweepLimits } from '../../../../server/ratelimit.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const OPTIONS = preflight;

function unauthorized(request: Request, error: 'invalid_token' | null, description: string) {
  const meta = `${publicOrigin(request)}/.well-known/oauth-protected-resource/api/mcp`;
  const challenge = [`Bearer resource_metadata="${meta}"`, `scope="${SCOPE}"`, ...(error ? [`error="${error}"`, `error_description="${description}"`] : [])].join(', ');
  return new Response(JSON.stringify({ jsonrpc: '2.0', error: { code: -32001, message: description }, id: null }), {
    status: 401,
    headers: { ...CORS, 'Content-Type': 'application/json', 'WWW-Authenticate': challenge },
  });
}

let lastSweep = 0;

async function handle(request: Request) {
  const header = request.headers.get('authorization') ?? '';
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m) return unauthorized(request, null, 'Sign in to Reelthetic to use this connector.');
  const auth = await verifyAccessToken(m[1].trim());
  if (!auth) {
    console.warn('[mcp] 401: unknown or expired access token');
    return unauthorized(request, 'invalid_token', 'The access token is invalid or expired.');
  }
  // A token minted for another resource must not be replayed here (RFC 8707).
  if (auth.resource && auth.resource.replace(/\/+$/, '') !== resourceUrl(request)) {
    console.warn(`[mcp] 401: token for ${auth.resource}, request is for ${resourceUrl(request)} (host ${request.headers.get('host')}, x-forwarded-host ${request.headers.get('x-forwarded-host')}, proto ${request.headers.get('x-forwarded-proto')})`);
    return unauthorized(request, 'invalid_token', 'The token was issued for another resource.');
  }
  if (Date.now() - lastSweep > 3_600_000) {
    lastSweep = Date.now();
    await Promise.all([sweep(), sweepLimits()]);
  }

  const server = buildServer({ user: auth.user, clientId: auth.clientId, origin: publicOrigin(request) });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    const res = await transport.handleRequest(request, {
      authInfo: { token: m[1].trim(), clientId: auth.clientId, scopes: [auth.scope], expiresAt: auth.expiresAt, extra: { userId: auth.user.id } },
    });
    return withCors(res);
  } finally {
    void server.close();
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
