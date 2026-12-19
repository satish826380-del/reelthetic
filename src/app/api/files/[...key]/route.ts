/**
 * GET /api/files/<key>?exp=&sig=: a stored file, through a signed URL. After checking the signature it
 * redirects to a short-lived Supabase Storage link, which serves the bytes (with Range, for seeking).
 */
import { storageUrl, verify } from '../../../../../server/storage.ts';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join('/');
  const q = new URL(request.url).searchParams;
  if (!verify(key, q.get('exp'), q.get('sig'))) return new Response('Link expired or invalid.', { status: 403 });
  // Valid a little past the app link, so a video that starts near the end of it can still finish.
  const left = Number(q.get('exp')) - Math.floor(Date.now() / 1000);
  const download = q.get('download')?.replace(/[^\w.-]/g, '_');
  let to: string | null;
  try {
    to = await storageUrl(key, Math.max(300, Math.min(left + 600, 24 * 3600)), download);
  } catch {
    return new Response('Storage isn’t set up on this server.', { status: 503 });
  }
  if (!to) return new Response('Not found.', { status: 404 });
  return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'private, max-age=60', 'Referrer-Policy': 'no-referrer' } });
}
