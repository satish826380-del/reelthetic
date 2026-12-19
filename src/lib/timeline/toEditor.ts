/**
 * Turns a saved timeline into editor clips, so every shot, element, transition and sound can be moved,
 * trimmed, deleted and edited by hand. Each clip carries its timeline object in `tl`; fromEditor.ts puts
 * the edits back into those objects, so fields the editor doesn't show (props, anchors, offsets) survive.
 *
 * Tracks: shots → video, elements → text, sound effects → fx (with the real files), transitions → fx too,
 * as silent markers named after their type.
 */
import type { AspectRatio, CaptionStyle, Clip } from '../../types';
import { identity } from '../clips.ts';
import { shotTimes, type Timeline, type TimelineElement } from './schema.ts';

export interface LoadContext {
  /** Preview URL and length of an uploaded file. */
  media: (id: string) => { url: string; duration: number; name: string } | undefined;
  sfx: (id: string) => { url: string; duration_s: number; name: string } | undefined;
}

/** How each element type previews in the editor (the server renders its own look for each type). */
const LOOKS: Record<TimelineElement['type'], CaptionStyle> = {
  caption: 'subtitle',
  keyword: 'keyword',
  depth_text: 'sandwich',
  neon_word: 'sliding-neon',
  card: 'pill',
  chip: 'pill',
  counter: 'punch',
  scene: 'hook',
  phone_mockup: 'pill',
};

/** The fields of a timeline that aren't clips: kept as they are when the edit is saved again. */
export type TimelineHeader = Omit<Timeline, 'shots' | 'elements' | 'transitions' | 'sfx'>;

const ASPECTS: [AspectRatio, number][] = [['9:16', 9 / 16], ['1:1', 1], ['16:9', 16 / 9]];
export const aspectOf = (w: number, h: number): AspectRatio => ASPECTS.reduce((a, b) => (Math.abs(b[1] - w / h) < Math.abs(a[1] - w / h) ? b : a))[0];

const db2gain = (db: number) => Math.min(1, Math.pow(10, db / 20));
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function timelineToEditor(t: Timeline, ctx: LoadContext) {
  const warnings: string[] = [];
  const base = { inPoint: 0, transform: identity, speed: 1, volume: 1 };
  const clips: Clip[] = [];

  for (const { shot, start, end } of shotTimes(t)) {
    const mediaId = shot.media_id ?? t.source.media_id;
    const m = ctx.media(mediaId);
    if (!m) warnings.push(`Shot ${shot.id}: its video (${mediaId}) isn't in this project.`);
    const length = r3(end - start);
    const zoom = shot.zoom_to !== shot.zoom_from;
    clips.push({
      ...base,
      id: shot.id,
      track: 'video',
      name: m?.name ?? 'Shot',
      start: r3(start),
      duration: length,
      inPoint: shot.src_in,
      sourceDuration: m?.duration,
      videoUrl: m?.url,
      transform: { ...identity, scale: shot.zoom_from },
      keyframes: zoom ? [{ t: 0, value: { ...identity, scale: shot.zoom_from } }, { t: length, value: { ...identity, scale: shot.zoom_to } }] : [],
      tl: { kind: 'shot', data: { ...shot, media_id: mediaId } },
    });
  }

  for (const e of t.elements) {
    const style = e.type === 'caption' && typeof e.props.style === 'string' ? (e.props.style as CaptionStyle) : LOOKS[e.type];
    clips.push({
      ...base,
      keyframes: [],
      id: e.id,
      track: 'text',
      name: e.type === 'caption' ? 'Caption' : e.type.replace(/_/g, ' '),
      start: e.start,
      duration: r3(e.end - e.start),
      text: e.text,
      captionStyle: style,
      layer: e.layer === 'behind_person' ? 'behind' : 'front',
      tl: { kind: 'element', data: { ...e } },
    });
  }

  t.sfx.forEach((c, i) => {
    const s = ctx.sfx(c.sfx_id);
    if (!s) warnings.push(`Sound "${c.sfx_id}" isn't in the sound library.`);
    const at = Math.max(0, c.t + c.offset_ms / 1000);
    const length = c.trim_s ?? s?.duration_s ?? 1;
    clips.push({
      ...base,
      keyframes: [],
      id: `sfx-${i}-${c.sfx_id}`,
      track: 'fx',
      name: s?.name.replace(/\.[^.]+$/, '') ?? c.sfx_id,
      start: r3(at),
      duration: r3(length),
      sourceDuration: s?.duration_s,
      audioUrl: s?.url,
      volume: db2gain(c.db),
      tl: { kind: 'sfx', data: { ...c } },
    });
  });

  t.transitions.forEach((x, i) => {
    clips.push({
      ...base,
      keyframes: [],
      id: `tr-${i}`,
      track: 'fx',
      name: `${x.type} transition`,
      start: r3(Math.max(0, x.at - x.duration / 2)),
      duration: x.duration,
      volume: 0,
      tl: { kind: 'transition', data: { ...x } },
    });
  });

  const { shots: _s, elements: _e, transitions: _t, sfx: _x, ...header } = t;
  return { clips, header: header as TimelineHeader, aspect: aspectOf(t.format.width, t.format.height), warnings };
}
