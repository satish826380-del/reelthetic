/**
 * POST /api/account/refund { edit_id, reason }: the signed-in user asks for an edit's credits back. Nothing is
 * refunded here: the request waits for you in the admin page (Refunds), where you approve or deny it.
 * Only for the user's own edits, up to REFUND_DAYS days old, that weren't already refunded or reviewed.
 */
import { HttpError, handle, requireUser } from '../../../../../server/auth.ts';
import { creditsEnabled, ownEdit, REFUND_DAYS, requestRefund } from '../../../../../server/credits.ts';
import { limit } from '../../../../../server/ratelimit.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = handle(async (request: Request) => {
  if (!creditsEnabled()) throw new HttpError(404, 'Not found.');
  const user = await requireUser(request);
  try {
    limit(`refund:${user.id}`, 10, 3600);
  } catch {
    throw new HttpError(429, 'Too many refund requests. Try again later.');
  }
  const b = (await request.json().catch(() => ({}))) as { edit_id?: unknown; reason?: unknown };
  const reason = typeof b.reason === 'string' ? b.reason.trim().slice(0, 500) : '';
  if (reason.length < 5) throw new HttpError(400, 'Say in a few words what went wrong.');

  const edit = typeof b.edit_id === 'string' ? await ownEdit(user.id, b.edit_id) : null;
  if (!edit) throw new HttpError(404, 'No such edit.');
  if (edit.status === 'refunded' || edit.status === 'refund_denied') throw new HttpError(400, 'This edit was already reviewed.');
  if (Date.now() - new Date(edit.created_at).getTime() > REFUND_DAYS * 86_400_000) {
    throw new HttpError(400, `Refunds can be asked for up to ${REFUND_DAYS} days after an edit.`);
  }
  const updated = await requestRefund(user.id, edit.id, reason);
  return Response.json({ ok: true, status: updated?.status ?? 'failed' });
});
