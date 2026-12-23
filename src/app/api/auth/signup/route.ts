/** POST /api/auth/signup { name, email, password }: makes the account. `session` is null while it waits for the email to be confirmed. */
import { handle } from '../../../../../server/auth.ts';
import { readJson } from '../../../../../server/body.ts';
import { publicOrigin } from '../../../../../server/oauth.ts';
import { signUp } from '../../../../../server/signin.ts';

export const runtime = 'nodejs';

export const POST = handle(async (request: Request) =>
  Response.json({ session: await signUp(request, await readJson(request), publicOrigin(request)) }, { headers: { 'Cache-Control': 'no-store' } }));
