/** POST /api/auth/signin { email, password }: checks the password with Supabase, within the limits in server/signin.ts. */
import { handle } from '../../../../../server/auth.ts';
import { readJson } from '../../../../../server/body.ts';
import { signIn } from '../../../../../server/signin.ts';

export const runtime = 'nodejs';

export const POST = handle(async (request: Request) =>
  Response.json({ session: await signIn(request, await readJson(request)) }, { headers: { 'Cache-Control': 'no-store' } }));
