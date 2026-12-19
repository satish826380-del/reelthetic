/**
 * The project timeline: one JSON document per project, saved as numbered versions. The web app,
 * the render worker and the MCP tools all validate with this schema before they save or render.
 * All times (`start`, `end`, `at`, `t`) are seconds on the OUTPUT timeline. Shots play back to back
 * in array order, so a shot's output position is the sum of the shots before it.
 */
import { z } from 'zod';

const rgb = z.tuple([z.number(), z.number(), z.number()]);
const id = z.string().min(1).max(64);
const seconds = z.number().finite().min(0);

export const SHOT = z.object({
  id,
  /** Seconds into the source media. */
  src_in: seconds,
  src_out: seconds,
  zoom_from: z.number().min(0.5).max(4).default(1),
  zoom_to: z.number().min(0.5).max(4).default(1),
  /** 0..1, which point of the frame the zoom closes in on. */
  anchor_x: z.number().min(0).max(1).default(0.5),
  anchor_y: z.number().min(0).max(1).default(0.5),
  /** A quick scale punch at the start of the shot. */
  pop: z.boolean().default(false),
  bw: z.boolean().default(false),
  /** Another uploaded file than `source.media_id` (multi-clip projects). */
  media_id: z.string().optional(),
}).refine((s) => s.src_out > s.src_in, { message: 'src_out must be after src_in', path: ['src_out'] });

export const ELEMENT_TYPES = ['caption', 'keyword', 'depth_text', 'card', 'scene', 'phone_mockup', 'neon_word', 'chip', 'counter'] as const;

export const ELEMENT = z.object({
  id,
  type: z.enum(ELEMENT_TYPES),
  start: seconds,
  end: seconds,
  layer: z.enum(['front', 'behind_person']).default('front'),
  text: z.string().max(400).default(''),
  props: z.record(z.string(), z.unknown()).default({}),
}).refine((e) => e.end > e.start, { message: 'end must be after start', path: ['end'] });

export const TRANSITION_TYPES = ['whip', 'flash', 'zoomblur', 'glitch', 'softpush'] as const;
export const TRANSITION = z.object({
  type: z.enum(TRANSITION_TYPES),
  at: seconds,
  duration: z.number().positive().max(2).default(0.25),
});

export const SFX_CUE = z.object({
  sfx_id: id,
  t: seconds,
  db: z.number().min(-60).max(12).default(0),
  /** Usually -peak_s * 1000, so the loudest point lands on `t`. */
  offset_ms: z.number().min(-10000).max(10000).default(0),
  /** Play only the first `trim_s` seconds of the sound (a short fade-out ends it). */
  trim_s: z.number().positive().max(60).optional(),
});

export const GRADE = z.object({
  /** Stops, -3..3. */
  exposure: z.number().min(-3).max(3).default(0),
  gamma: z.number().min(0.1).max(4).default(1),
  /** Per-channel gain for white balance. */
  wb: rgb.default([1, 1, 1]),
  contrast: z.number().min(0).max(3).default(1),
  saturation: z.number().min(0).max(3).default(1),
  /** -1..1 per channel, pushed into the shadows. */
  shadow_tint: rgb.default([0, 0, 0]),
  /** 0..1 strength. */
  vignette: z.number().min(0).max(1).default(0),
});

export const TIMELINE = z.object({
  preset_id: z.string().nullable().default(null),
  preset_version: z.number().int().nullable().default(null),
  variant: z.string().nullable().default(null),
  source: z.object({ media_id: z.string().min(1), fps: z.number().positive().default(30) }),
  format: z.object({ width: z.number().int().default(1080), height: z.number().int().default(1920), fps: z.number().positive().default(30) }).default({ width: 1080, height: 1920, fps: 30 }),
  shots: z.array(SHOT).min(1).max(2000),
  elements: z.array(ELEMENT).max(2000).default([]),
  transitions: z.array(TRANSITION).max(500).default([]),
  sfx: z.array(SFX_CUE).max(1000).default([]),
  music: z.object({ track_id: z.string().nullable().default(null), duck_db: z.number().min(-60).max(0).default(-20) }).default({ track_id: null, duck_db: -20 }),
  grade: GRADE.default(GRADE.parse({})),
  loudness: z.object({ target_lufs: z.number().min(-40).max(-5).default(-14), true_peak: z.number().min(-9).max(0).default(-1) }).default({ target_lufs: -14, true_peak: -1 }),
});

export type Timeline = z.infer<typeof TIMELINE>;
export type TimelineInput = z.input<typeof TIMELINE>;
export type Shot = z.infer<typeof SHOT>;
export type TimelineElement = z.infer<typeof ELEMENT>;
export type SfxCue = z.infer<typeof SFX_CUE>;

/** Each shot's place on the output timeline. */
export function shotTimes(t: Pick<Timeline, 'shots'>) {
  let at = 0;
  return t.shots.map((s) => {
    const start = at;
    at += s.src_out - s.src_in;
    return { shot: s, start, end: at };
  });
}

export const timelineDuration = (t: Pick<Timeline, 'shots'>) => t.shots.reduce((n, s) => n + (s.src_out - s.src_in), 0);

/** Parses and fills defaults. Errors are flattened to "path: message" lines. */
export function parseTimeline(input: unknown): { ok: true; timeline: Timeline } | { ok: false; errors: string[] } {
  const r = TIMELINE.safeParse(input);
  if (r.success) return { ok: true, timeline: r.data };
  return { ok: false, errors: r.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) };
}
