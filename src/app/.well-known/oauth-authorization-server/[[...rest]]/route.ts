/** RFC 8414 authorization-server metadata. */
import { CORS, preflight } from '../../../../../server/cors.ts';
import { authServerMetadata } from '../../../../../server/oauth.ts';

export const runtime = 'nodejs';
export const GET = (request: Request) => Response.json(authServerMetadata(request), { headers: CORS });
export const OPTIONS = preflight;
