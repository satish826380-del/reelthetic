/**
 * Converts the editor's clips into the timeline JSON the render worker reads. Shots come from the video
 * track in order; captions from the text track. Times are remapped onto the packed output timeline
 * (gaps between shots are closed), since timeline shots always play back to back.
 */
import type { AspectRatio, Clip } from '../../types';
import { layerOf } from '../captions.ts';
import { transformAt } from '../clips.ts';
import type { SfxCue, TimelineInput } from './schema.ts';
import type { TimelineHeader } from './toEditor.ts';

const FORMAT: Record<AspectRatio, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '16:9': { width: 1920, height: 1080 },
};

const aspectOfFormat = (f: { width: number; height: number }): AspectRatio => (f.width === f.height ? '1:1' : f.width > f.height ? '16:9' : '9:16');
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const clampZoom = (z: number) => Math.min(4, Math.max(0.5, z));

export interface Converted {
  timeline: TimelineInput;
  warnings: string[];
}

/** `mediaIdOf` gives the server media id for a clip's source URL (uploaded beforehand). */
/**
 * `header` is the loaded timeline's other fields (preset, grade, music, loudness), kept as they are.
 * `sfxIdOf` gives the sound library id of an fx clip's file, for sounds added by hand.
 */
export function timelineFromEditor(
  clips: Clip[],
  aspect: AspectRatio,
  mediaIdOf: (url: string) => string | undefined,
  header?: TimelineHeader | null,
  sfxIdOf: (url: string) => string | undefined = () => undefined,
): Converted {
  const warnings: string[] = [];
  const video = clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start);
  const shots: NonNullable<TimelineInput['shots']> = [];
  /** Editor time → output time, per shot. */
  const spans: { from: number; to: number; out: number }[] = [];
  let out = 0;
  for (const c of video) {
    const loaded = c.tl?.kind === 'shot' ? c.tl.data : null;
    if (!loaded && (c.scene || !c.videoUrl)) {
      warnings.push(`"${c.name}" is sample footage and was left out.`);
      continue;
    }
    const media = (loaded?.media_id as string | undefined) ?? mediaIdOf(c.videoUrl!);
    if (!media) {
      warnings.push(`"${c.name}" isn't uploaded yet and was left out.`);
      continue;
    }
    if (Math.abs(c.speed - 1) > 1e-3) warnings.push(`"${c.name}" plays at ${c.speed}× in the editor; the server render plays it at normal speed.`);
    const length = c.duration;
    const a = transformAt(c, 0);
    const b = transformAt(c, length);
    shots.push({
      id: c.id,
      media_id: media,
      src_in: r3(c.inPoint),
      src_out: r3(c.inPoint + length),
      zoom_from: clampZoom(r3(a.scale)),
      zoom_to: clampZoom(r3(b.scale)),
      anchor_x: (loaded?.anchor_x as number | undefined) ?? 0.5,
      anchor_y: (loaded?.anchor_y as number | undefined) ?? 0.5,
      pop: (loaded?.pop as boolean | undefined) ?? false,
      bw: (loaded?.bw as boolean | undefined) ?? false,
    });
    spans.push({ from: c.start, to: c.start + length, out });
    out += length;
  }
  const map = (t: number) => {
    for (const s of spans) if (t >= s.from && t <= s.to) return s.out + (t - s.from);
    // In a gap: snap to the next shot's start.
    const next = spans.find((s) => s.from > t);
    return next ? next.out : out;
  };
  const elements: NonNullable<TimelineInput['elements']> = [];
  for (const c of clips.filter((x) => x.track === 'text' && x.text?.trim()).sort((a, b) => a.start - b.start)) {
    const start = r3(map(c.start));
    const end = r3(Math.min(out, map(c.start + c.duration)));
    if (end - start < 0.05) continue;
    const loaded = c.tl?.kind === 'element' ? (c.tl.data as { type: NonNullable<TimelineInput['elements']>[number]['type']; props?: Record<string, unknown> }) : null;
    const type = loaded?.type ?? 'caption';
    elements.push({
      id: c.id,
      type,
      start,
      end,
      layer: layerOf(c) === 'behind' ? 'behind_person' : 'front',
      text: c.text!.replace(/\*/g, '').trim(),
      props: type === 'caption' ? { ...(loaded?.props ?? {}), style: c.captionStyle ?? null, color: c.color ?? null } : { ...(loaded?.props ?? {}) },
    });
  }

  const transitions: NonNullable<TimelineInput['transitions']> = [];
  const sfx: SfxCue[] = [];
  let unsent = 0;
  for (const c of clips.filter((x) => x.track === 'fx' || x.track === 'audio').sort((a, b) => a.start - b.start)) {
    if (c.tl?.kind === 'transition') {
      const d = c.tl.data as { type: NonNullable<TimelineInput['transitions']>[number]['type'] };
      const at = r3(map(c.start + c.duration / 2));
      if (at > 0 && at < out) transitions.push({ type: d.type, at, duration: r3(Math.min(2, c.duration)) });
      continue;
    }
    const cue = c.tl?.kind === 'sfx' ? (c.tl.data as SfxCue) : null;
    const id = cue?.sfx_id ?? (c.audioUrl ? sfxIdOf(c.audioUrl) : undefined);
    if (c.track !== 'fx' || !id) {
      unsent++;
      continue;
    }
    if (c.volume <= 0) continue;
    const offset = cue?.offset_ms ?? 0;
    const t = r3(map(c.start) - offset / 1000);
    if (t < 0 || t >= out) continue;
    if (c.inPoint > 0.01) warnings.push(`"${c.name}" was trimmed at its start; server renders play sounds from their beginning.`);
    const full = c.sourceDuration ?? Infinity;
    sfx.push({
      sfx_id: id,
      t,
      db: Math.max(-60, Math.round(20 * Math.log10(c.volume) * 10) / 10),
      offset_ms: offset,
      ...(c.duration < full - 0.01 ? { trim_s: r3(c.duration) } : {}),
    });
  }
  if (unsent) warnings.push(`${unsent} music/sound clip(s) aren't from the sound library, so server renders leave them out.`);
  const first = shots[0]?.media_id ?? '';
  return {
    timeline: {
      ...(header ?? {}),
      source: { media_id: first, fps: header?.source.fps ?? 30 },
      format: header && aspect === aspectOfFormat(header.format) ? header.format : { ...FORMAT[aspect], fps: 30 },
      shots: shots.map(({ media_id, ...s }) => (media_id === first ? s : { ...s, media_id })),
      elements,
      transitions,
      sfx,
      loudness: header?.loudness ?? { target_lufs: -14, true_peak: -1 },
    },
    warnings,
  };
}
