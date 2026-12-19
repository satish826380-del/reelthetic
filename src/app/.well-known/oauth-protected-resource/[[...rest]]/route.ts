/** RFC 9728 protected-resource metadata for /api/mcp (also served at .../oauth-protected-resource/api/mcp). */
import { CORS, preflight } from '../../../../../server/cors.ts';
import { protectedResourceMetadata } from '../../../../../server/oauth.ts';

export const runtime = 'nodejs';
export const GET = (request: Request) => Response.json(protectedResourceMetadata(request), { headers: CORS });
export const OPTIONS = preflight;
