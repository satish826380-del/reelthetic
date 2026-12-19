import type { Reference } from '../types';
import { SCENE_IDS } from './scenes';
import { uid } from './utils';

export const NEW_REFERENCE = {
  tags: ['New'],
  pace: 8,
  mood: ['#101010', '#303030', '#606060', '#A0A0A0', '#E0E0E0'],
  style: { captionStyle: 'punch', transition: 'fade' },
} satisfies Partial<Reference>;

export const BAD_LINK = 'That doesn’t look like a link. Paste the full address of a reel.';

/** Builds a placeholder reference from a pasted link, or null if it isn't one. */
export function referenceFromLink(raw: string): Reference | null {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return null;
  }
  if (!url.hostname.includes('.')) return null;
  const seed = [...url.href].reduce((n, ch) => n + ch.charCodeAt(0), 0);
  const host = url.hostname.replace(/^www\./, '');
  return {
    ...NEW_REFERENCE,
    id: uid('ref'),
    title: `Reel from ${host}`,
    handle: url.pathname.match(/@[\w.]+/)?.[0] ?? host,
    duration: 15,
    url: url.href,
    scenes: [0, 3, 5].map((o) => SCENE_IDS[(seed + o) % SCENE_IDS.length]),
  };
}
