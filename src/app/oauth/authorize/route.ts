/**
 * The OAuth consent page. GET shows "Allow <app> to use your Reelthetic account?" (sending you to sign in
 * first if needed); POST is the form's answer and redirects back to the app with a code or an error.
 */
import { currentUser, HttpError } from '../../../../server/auth.ts';
import { readText } from '../../../../server/body.ts';
import { checkConsentToken, consentToken, denyRedirect, issueCode, publicOrigin, readAuthRequest } from '../../../../server/oauth.ts';

export const runtime = 'nodejs';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** `back` is where the form may send the browser afterwards: Chrome applies form-action to the redirect too. */
function page(title: string, body: string, status = 200, back = '') {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Reelthetic</title><meta name="referrer" content="no-referrer">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0B0C10;color:#fff;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;padding:16px}
.card{width:100%;max-width:420px;border-radius:28px;padding:28px;background:linear-gradient(180deg,#17181C,#1E1F24);box-shadow:inset 0 1px 0 rgba(255,255,255,.06),inset 0 0 0 1px rgba(255,255,255,.05)}
.logo{display:flex;align-items:center;gap:10px;font:500 22px Georgia,serif}.mark{width:32px;height:32px;border-radius:9px;background:linear-gradient(180deg,#1D4DFF,#0A9DFF)}
h1{font-weight:400;font-size:26px;line-height:1.15;margin:22px 0 8px}p{color:rgba(255,255,255,.62);margin:0 0 10px}b{color:#fff;font-weight:500}
ul{margin:16px 0 22px;padding:0;list-style:none}li{padding:8px 0;border-top:1px solid rgba(255,255,255,.08);color:rgba(255,255,255,.8)}li:before{content:"✓";color:#3B8BFF;margin-right:10px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:8px}button{height:46px;border:0;border-radius:999px;font:500 15px system-ui;cursor:pointer}
.yes{background:linear-gradient(180deg,#1D4DFF,#0A9DFF);color:#fff}.no{background:rgba(255,255,255,.08);color:#fff}.who{font-size:13px;overflow-wrap:anywhere}
</style></head><body><main class="card"><div class="logo"><span class="mark"></span>reelthetic</div>${body}</main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; form-action 'self'${back ? ` ${back}` : ''}; frame-ancestors 'none'` } });
}

const fatal = (msg: string) => page('Cannot connect', `<h1>Can’t connect this app</h1><p>${esc(msg)}</p>`, 400);

/** Shows an explained problem as a page, since a person is looking at it. */
const shown = (fn: (request: Request) => Promise<Response>) => async (request: Request) => {
  try {
    return await fn(request);
  } catch (e) {
    if (e instanceof HttpError) return fatal(e.message);
    throw e;
  }
};

export const GET = shown(async (request) => {
  const url = new URL(request.url);
  const read = await readAuthRequest(url.searchParams);
  if (!read.ok) return 'fatal' in read ? fatal(read.fatal) : Response.redirect(read.redirect, 302);
  const user = await currentUser(request);
  const query = url.searchParams.toString();
  if (!user) return Response.redirect(`${publicOrigin(request)}/signin?next=${encodeURIComponent(`/oauth/authorize?${query}`)}`, 302);
  // Any app can register under any name, so say where the answer really goes.
  const app = read.req.client.client_name || 'An app';
  const back = new URL(read.req.redirect_uri);
  return page(
    'Allow access',
    `<h1>Allow <b>${esc(app)}</b> to use your Reelthetic account?</h1>
<p class="who">Signed in as <!--email_off--><b>${esc(user.email)}</b><!--/email_off--></p>
<ul><li>See your plan, credits and unlocked styles</li><li>Start edits, which spend your credits</li><li>Write down the words in videos you send, and read those transcripts</li></ul>
<p>You’ll go back to <b>${esc(back.host)}</b>. Only allow this if you started connecting from there. You can disconnect it from Claude at any time.</p>
<form method="post" action="/oauth/authorize"><input type="hidden" name="query" value="${esc(query)}"><input type="hidden" name="csrf" value="${esc(consentToken(user, query))}">
<div class="row"><button class="no" name="decision" value="deny">Cancel</button><button class="yes" name="decision" value="allow" autofocus>Allow</button></div></form>`,
    200,
    back.origin,
  );
});

export const POST = shown(async (request) => {
  const form = new URLSearchParams(await readText(request));
  const query = form.get('query') ?? '';
  const read = await readAuthRequest(new URLSearchParams(query));
  if (!read.ok) return 'fatal' in read ? fatal(read.fatal) : Response.redirect(read.redirect, 303);
  const user = await currentUser(request);
  if (!user || !checkConsentToken(user, query, form.get('csrf') ?? '')) return fatal('This sign-in page expired. Start connecting again from Claude.');
  const to = form.get('decision') === 'allow' ? await issueCode(user, read.req) : denyRedirect(read.req);
  return Response.redirect(to, 303);
});
