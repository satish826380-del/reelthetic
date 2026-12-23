/** Reading request bodies with a size cap that holds even when Content-Length is missing or wrong. */
import { HttpError } from './auth.ts';

export async function readBytes(request: Request, max: number, tooLarge = 'The request is too large.'): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(request.headers.get('content-length') ?? 0) > max) throw new HttpError(413, tooLarge);
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      void reader.cancel().catch(() => {});
      throw new HttpError(413, tooLarge);
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

const SMALL = 32 * 1024;
export const readText = async (request: Request, max = SMALL, tooLarge?: string) => new TextDecoder().decode(await readBytes(request, max, tooLarge));

/** The body as a JSON object, or {} when it isn't one. */
export async function readJson(request: Request, max = SMALL, tooLarge?: string): Promise<Record<string, unknown>> {
  const text = await readText(request, max, tooLarge);
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
