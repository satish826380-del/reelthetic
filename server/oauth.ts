/**
 * OAuth 2.1 authorization server for the MCP connector, following the MCP authorization spec:
 * protected-resource metadata (RFC 9728), authorization-server metadata (RFC 8414), dynamic client
 * registration (RFC 7591), authorization code + PKCE S256 only, public clients, rotating refresh tokens.
 * Codes and tokens are stored only as SHA-256 hashes.
 *
 * Who the user is comes from the app's own sign-in (server/auth.ts `currentUser`) on the consent page.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError, type User } from './auth.ts';
import { exec, json, one, tx } from './db/index.ts';

export const SCOPE = 'reelthetic';
const CODE_TTL = 5 * 60;
const ACCESS_TTL = 60 * 60;
const REFRESH_TTL = 30 * 24 * 60 * 60;

const nowS = () => Math.floor(Date.now() / 1000);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(32).toString('base64url');

/** The public origin (scheme + host) the client sees: APP_PUBLIC_URL, else the forwarded host, else the request's. */
export function publicOrigin(request: Request) {
  const fixed = process.env.APP_PUBLIC_URL?.replace(/\/+$/, '');
  if (fixed) return fixed;
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim() || request.headers.get('host') || url.host;
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() || url.protocol.replace(':', '');
  return `${proto}://${host}`;
}

export const resourceUrl = (request: Request) => `${publicOrigin(request)}/api/mcp`;

export function protectedResourceMetadata(request: Request) {
  const origin = publicOrigin(request);
  return {
    resource: `${origin}/api/mcp`,
    authorization_servers: [origin],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ['header'],
    resource_name: 'Reelthetic',
  };
}

export function authServerMetadata(request: Request) {
  const origin = publicOrigin(request);
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    revocation_endpoint: `${origin}/api/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [SCOPE],
  };
}

// ---- Clients (dynamic registration) ----

export interface Client {
  client_id: string;
  client_name: string;
  redirect_uris: string[];
}

/** Redirects must be https, or http on this machine (for local tools like the MCP Inspector). */
function okRedirect(uri: string) {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch {
    return false;
  }
}

export async function registerClient(body: unknown): Promise<Client & { client_id_issued_at: number; token_endpoint_auth_method: 'none'; grant_types: string[]; response_types: string[] }> {
  const b = (body ?? {}) as { redirect_uris?: unknown; client_name?: unknown };
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.filter((u): u is string => typeof u === 'string' && u.length <= 2000) : [];
  if (!uris.length || uris.length > 10) throw new OAuthError(400, 'invalid_redirect_uri', 'Give 1 to 10 redirect_uris.');
  const bad = uris.find((u) => !okRedirect(u));
  if (bad) throw new OAuthError(400, 'invalid_redirect_uri', `Redirect URIs must be https (or http on localhost): ${bad}`);
  const name = typeof b.client_name === 'string' ? b.client_name.slice(0, 100) : '';
  const id = `rc_${randomBytes(16).toString('hex')}`;
  await exec('INSERT INTO oauth_clients (client_id, client_name, redirect_uris) VALUES (?, ?, ?)', id, name, JSON.stringify(uris));
  return {
    client_id: id,
    client_name: name,
    redirect_uris: uris,
    client_id_issued_at: nowS(),
    token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
  };
}

export async function getClient(id: string | null): Promise<Client | null> {
  if (!id) return null;
  const r = await one<{ client_id: string; client_name: string; redirect_uris: string }>('SELECT * FROM oauth_clients WHERE client_id = ?', id);
  return r ? { client_id: r.client_id, client_name: r.client_name, redirect_uris: json<string[]>(r.redirect_uris, []) } : null;
}

export class OAuthError extends HttpError {
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(status, message);
    this.code = code;
  }
}

export const oauthErrorResponse = (e: unknown) => {
  if (e instanceof HttpError) {
    const headers = { 'Cache-Control': 'no-store', ...(e.retryAfter ? { 'Retry-After': String(e.retryAfter) } : {}) };
    return Response.json({ error: e instanceof OAuthError ? e.code : 'invalid_request', error_description: e.message }, { status: e.status, headers });
  }
  console.error(e);
  return Response.json({ error: 'server_error' }, { status: 500 });
};

// ---- Authorization request ----

export interface AuthRequest {
  client: Client;
  redirect_uri: string;
  state: string | null;
  code_challenge: string;
  scope: string;
  resource: string | null;
}

/**
 * Checks an authorization request. Problems with the client or redirect URI can't be sent back to the
 * client (we can't trust where to send them), so they come back as `fatal`; the rest go to the redirect.
 */
export async function readAuthRequest(params: URLSearchParams): Promise<{ ok: true; req: AuthRequest } | { ok: false; fatal: string } | { ok: false; redirect: string }> {
  const client = await getClient(params.get('client_id'));
  if (!client) return { ok: false, fatal: 'This app is not registered with Reelthetic. Remove the connector and add it again.' };
  const redirect_uri = params.get('redirect_uri') ?? (client.redirect_uris.length === 1 ? client.redirect_uris[0] : '');
  if (!client.redirect_uris.includes(redirect_uri)) return { ok: false, fatal: 'The redirect address does not match the one this app registered.' };
  const state = params.get('state');
  const fail = (error: string, description: string) => {
    const u = new URL(redirect_uri);
    u.searchParams.set('error', error);
    u.searchParams.set('error_description', description);
    if (state) u.searchParams.set('state', state);
    return { ok: false as const, redirect: u.toString() };
  };
  if (params.get('response_type') !== 'code') return fail('unsupported_response_type', 'Only response_type=code is supported.');
  const challenge = params.get('code_challenge') ?? '';
  if (params.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) return fail('invalid_request', 'PKCE with code_challenge_method=S256 is required.');
  const scope = (params.get('scope') ?? SCOPE).split(/\s+/).filter(Boolean);
  if (scope.some((s) => s !== SCOPE)) return fail('invalid_scope', `Only the "${SCOPE}" scope exists.`);
  return { ok: true, req: { client, redirect_uri, state, code_challenge: challenge, scope: SCOPE, resource: params.get('resource') } };
}

const secret = () => {
  const s = process.env.OAUTH_SECRET || process.env.STORAGE_SIGNING_SECRET;
  if (!s) throw new Error('Set OAUTH_SECRET (or STORAGE_SIGNING_SECRET) to sign consent forms.');
  return s;
};

/** A token tying the consent form to this user and this exact request, so another site can't post it. */
export function consentToken(user: User, query: string, at = nowS()) {
  const mac = createHmac('sha256', secret()).update(`${user.id}\n${at}\n${query}`).digest('base64url');
  return `${at}.${mac}`;
}

export function checkConsentToken(user: User, query: string, value: string) {
  const [at, mac] = value.split('.');
  if (!at || !mac || nowS() - Number(at) > 15 * 60) return false;
  const want = Buffer.from(consentToken(user, query, Number(at)).split('.')[1]);
  const got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** The user said yes: a one-time code to send back on the redirect. */
export async function issueCode(user: User, req: AuthRequest) {
  const code = token();
  await exec(
    'INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, scope, resource, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    sha(code), req.client.client_id, user.id, req.redirect_uri, req.code_challenge, req.scope, req.resource, nowS() + CODE_TTL,
  );
  const u = new URL(req.redirect_uri);
  u.searchParams.set('code', code);
  if (req.state) u.searchParams.set('state', req.state);
  return u.toString();
}

export function denyRedirect(req: AuthRequest) {
  const u = new URL(req.redirect_uri);
  u.searchParams.set('error', 'access_denied');
  u.searchParams.set('error_description', 'The user did not allow access.');
  if (req.state) u.searchParams.set('state', req.state);
  return u.toString();
}

// ---- Tokens ----

async function issueTokens(clientId: string, userId: string, scope: string, resource: string | null) {
  const access = token();
  const refresh = token();
  await exec('INSERT INTO oauth_tokens (token_hash, kind, client_id, user_id, scope, resource, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)', sha(access), 'access', clientId, userId, scope, resource, nowS() + ACCESS_TTL);
  await exec('INSERT INTO oauth_tokens (token_hash, kind, client_id, user_id, scope, resource, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)', sha(refresh), 'refresh', clientId, userId, scope, resource, nowS() + REFRESH_TTL);
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL, refresh_token: refresh, scope };
}

const s256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

/** POST /api/oauth/token, form-encoded. */
export async function tokenRequest(form: URLSearchParams) {
  const grant = form.get('grant_type');
  const client = await getClient(form.get('client_id'));
  if (!client) throw new OAuthError(401, 'invalid_client', 'Unknown client_id.');
  if (grant === 'authorization_code') {
    const code = form.get('code') ?? '';
    const verifier = form.get('code_verifier') ?? '';
    const tokens = await tx(async () => {
      const row = await one<{ client_id: string; user_id: string; redirect_uri: string; code_challenge: string; scope: string; resource: string | null; expires_at: number; used: number }>(
        'SELECT * FROM oauth_codes WHERE code_hash = ? FOR UPDATE', sha(code));
      if (!row || row.client_id !== client.client_id) throw new OAuthError(400, 'invalid_grant', 'Unknown code.');
      if (row.used) {
        // A code used twice may have been stolen: revoke what it gave out. Returned rather than thrown,
        // so the transaction commits the revocation.
        await exec("UPDATE oauth_tokens SET revoked = 1 WHERE client_id = ? AND user_id = ?", row.client_id, row.user_id);
        return null;
      }
      if (row.expires_at < nowS()) throw new OAuthError(400, 'invalid_grant', 'The code expired.');
      const redirect = form.get('redirect_uri');
      if (redirect && redirect !== row.redirect_uri) throw new OAuthError(400, 'invalid_grant', 'redirect_uri does not match.');
      if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || s256(verifier) !== row.code_challenge) throw new OAuthError(400, 'invalid_grant', 'PKCE check failed.');
      await exec('UPDATE oauth_codes SET used = 1 WHERE code_hash = ?', sha(code));
      return issueTokens(client.client_id, row.user_id, row.scope, row.resource);
    });
    if (!tokens) throw new OAuthError(400, 'invalid_grant', 'This code was already used.');
    return tokens;
  }
  if (grant === 'refresh_token') {
    const refresh = form.get('refresh_token') ?? '';
    return await tx(async () => {
      const row = await one<{ client_id: string; user_id: string; scope: string; resource: string | null; expires_at: number; revoked: number }>(
        "SELECT * FROM oauth_tokens WHERE token_hash = ? AND kind = 'refresh' FOR UPDATE", sha(refresh));
      if (!row || row.client_id !== client.client_id || row.revoked || row.expires_at < nowS()) throw new OAuthError(400, 'invalid_grant', 'The refresh token is not valid.');
      // Rotation: each refresh token works once.
      await exec('UPDATE oauth_tokens SET revoked = 1 WHERE token_hash = ?', sha(refresh));
      return issueTokens(client.client_id, row.user_id, row.scope, row.resource);
    });
  }
  throw new OAuthError(400, 'unsupported_grant_type', 'Use authorization_code or refresh_token.');
}

export async function revoke(tokenValue: string) {
  await exec('UPDATE oauth_tokens SET revoked = 1 WHERE token_hash = ?', sha(tokenValue));
}

/** The user and client behind a bearer access token, or null. */
export async function verifyAccessToken(tokenValue: string) {
  const row = await one<{ client_id: string; user_id: string; scope: string; resource: string | null; expires_at: number; revoked: number }>(
    "SELECT * FROM oauth_tokens WHERE token_hash = ? AND kind = 'access'", sha(tokenValue));
  if (!row || row.revoked || row.expires_at < nowS()) return null;
  const user = await one<User>('SELECT id, email, name FROM users WHERE id = ?', row.user_id);
  return user ? { user, clientId: row.client_id, scope: row.scope, expiresAt: row.expires_at, resource: row.resource } : null;
}

/** Drops expired codes and tokens. */
export async function sweep() {
  await exec('DELETE FROM oauth_codes WHERE expires_at < ?', nowS() - 3600);
  await exec('DELETE FROM oauth_tokens WHERE expires_at < ?', nowS() - 86400);
}
