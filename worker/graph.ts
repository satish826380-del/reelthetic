/**
 * Turns a timeline into ffmpeg arguments. Pure: no files are read, so it can be unit-tested.
 *
 * Picture: each shot is trimmed from its source, scaled to cover the output frame, zoomed from
 * zoom_from to zoom_to around its anchor (plus an optional pop), optionally black-and-white, then all
 * shots are concatenated. The grade, transitions and text elements are applied on the joined stream,
 * so every time in the timeline is an output time.
 *
 * Sound: the voice (the shots' own audio) gets an 80 Hz high-pass and a compressor. SFX are placed at
 * t + offset_ms, mixed into a bus and ducked under the voice with a sidechain compressor. The mix is
 * then loudness-normalised in two passes (see `audioArgs` for pass 1) to the timeline's target LUFS
 * with a -1 dBTP ceiling.
 */
import { shotTimes, timelineDuration, type Timeline } from '../src/lib/timeline/schema.ts';

export interface Inputs {
  /** Local path of each media id the timeline uses, and whether it has sound. */
  media: Record<string, { path: string; hasAudio: boolean; fps?: number }>;
  /** Local path of each sfx id; missing ones are skipped with a warning. */
  sfx: Record<string, string | undefined>;
  /** Fonts for drawtext. */
  fonts: { latin: string; devanagari?: string };
  /** Writes an element's text to a file and returns its path (drawtext reads text from files, no escaping). */
  textFile: (id: string, text: string) => string;
}

export interface Measured {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

export interface RenderSettings {
  type: 'preview' | 'final';
}

const f = (n: number, d = 4) => String(+n.toFixed(d));
/**
 * Quotes a filter option value. The single quotes protect commas from the graph parser; the colons
 * are escaped for the option parser (Windows paths like C:/...). Paths use forward slashes.
 */
const q = (s: string) => `'${s.replace(/\\/g, '/').replace(/'/g, '').replace(/:/g, '\\:')}'`;
const between = (a: number, b: number) => q(`between(t,${f(Math.max(0, a))},${f(b)})`);

export interface Plan {
  inputs: string[];
  /** Input index of each media id and sfx id. */
  mediaIndex: Record<string, number>;
  sfxIndex: Record<string, number>;
  warnings: string[];
  duration: number;
}

export function planInputs(t: Timeline, inp: Inputs): Plan {
  const warnings: string[] = [];
  const inputs: string[] = [];
  const mediaIndex: Record<string, number> = {};
  const sfxIndex: Record<string, number> = {};
  for (const s of t.shots) {
    const id = s.media_id ?? t.source.media_id;
    if (mediaIndex[id] !== undefined) continue;
    if (!inp.media[id]) throw new Error(`Media ${id} is not available to the worker.`);
    mediaIndex[id] = inputs.length;
    inputs.push(inp.media[id].path);
  }
  for (const c of t.sfx) {
    if (sfxIndex[c.sfx_id] !== undefined) continue;
    const p = inp.sfx[c.sfx_id];
    if (!p) {
      warnings.push(`Sound effect "${c.sfx_id}" was not found and was left out.`);
      continue;
    }
    sfxIndex[c.sfx_id] = inputs.length;
    inputs.push(p);
  }
  if (t.music.track_id) warnings.push('Music tracks are not supported yet; music was left out.');
  return { inputs, mediaIndex, sfxIndex, warnings, duration: timelineDuration(t) };
}

// ---- Picture ----

function shotVideo(t: Timeline, plan: Plan, i: number) {
  const s = t.shots[i];
  const { width: W, height: H, fps } = t.format;
  const idx = plan.mediaIndex[s.media_id ?? t.source.media_id];
  const d = s.src_out - s.src_in;
  const chain = [
    `trim=start=${f(s.src_in)}:end=${f(s.src_out)}`,
    'setpts=PTS-STARTPTS',
    `fps=${fps}`,
    `scale=${W}:${H}:force_original_aspect_ratio=increase`,
    `crop=${W}:${H}`,
    'setsar=1',
  ];
  const zooms = Math.abs(s.zoom_to - s.zoom_from) > 1e-3 || Math.abs(s.zoom_from - 1) > 1e-3 || s.pop;
  if (zooms) {
    // Linear zoom over the shot, plus an 8% punch that settles in 0.18 s when `pop` is on.
    const z = `(${f(s.zoom_from)}+${f(s.zoom_to - s.zoom_from)}*min(t/${f(Math.max(d, 0.001))},1)${s.pop ? '+0.08*max(0,1-t/0.18)' : ''})`;
    chain.push(`scale=w=${q(`max(${W},trunc(${W}*${z}/2)*2)`)}:h=${q(`max(${H},trunc(${H}*${z}/2)*2)`)}:eval=frame`);
    chain.push(`crop=${W}:${H}:x=${q(`(iw-${W})*${f(s.anchor_x)}`)}:y=${q(`(ih-${H})*${f(s.anchor_y)}`)}`);
  }
  if (s.bw) chain.push('hue=s=0');
  // Rounding in the zoom can leave a non-square pixel aspect, which concat refuses.
  chain.push('setsar=1');
  return `[${idx}:v]${chain.join(',')}[v${i}]`;
}

function grade(t: Timeline) {
  const g = t.grade;
  const out: string[] = [];
  const gain = 2 ** g.exposure;
  const [r, gr, b] = g.wb.map((x) => x * gain);
  if ([r, gr, b].some((x) => Math.abs(x - 1) > 1e-3)) out.push(`colorchannelmixer=rr=${f(r)}:gg=${f(gr)}:bb=${f(b)}`);
  if (Math.abs(g.contrast - 1) > 1e-3 || Math.abs(g.saturation - 1) > 1e-3 || Math.abs(g.gamma - 1) > 1e-3)
    out.push(`eq=contrast=${f(g.contrast)}:saturation=${f(g.saturation)}:gamma=${f(g.gamma)}`);
  if (g.shadow_tint.some((x) => Math.abs(x) > 1e-3)) {
    const [rs, gs, bs] = g.shadow_tint.map((x) => Math.max(-1, Math.min(1, x)));
    out.push(`colorbalance=rs=${f(rs)}:gs=${f(gs)}:bs=${f(bs)}`);
  }
  if (g.vignette > 1e-3) out.push(`vignette=angle=${f(0.15 + g.vignette * 0.85)}`);
  return out;
}

function transitions(t: Timeline) {
  const out: string[] = [];
  for (const tr of t.transitions) {
    const a = tr.at - tr.duration / 2;
    const b = tr.at + tr.duration / 2;
    const on = between(a, b);
    const ramp = `max(0,1-abs(t-${f(tr.at)})/${f(tr.duration / 2)})`;
    if (tr.type === 'flash') out.push(`eq=brightness=${q(`0.9*${ramp}`)}:eval=frame:enable=${on}`);
    else if (tr.type === 'whip') out.push(`gblur=sigma=70:sigmaV=0.5:steps=2:enable=${on}`);
    else if (tr.type === 'zoomblur') out.push(`gblur=sigma=22:steps=2:enable=${on}`, `eq=brightness=${q(`0.15*${ramp}`)}:eval=frame:enable=${on}`);
    else if (tr.type === 'glitch') out.push(`rgbashift=rh=-22:bh=22:gv=6:enable=${on}`, `noise=alls=35:allf=t:enable=${on}`);
    else if (tr.type === 'softpush') out.push(`gblur=sigma=10:steps=1:enable=${on}`, `eq=brightness=${q(`0.08*${ramp}`)}:eval=frame:enable=${on}`);
  }
  return out;
}

/** Default placement per element type: y as a fraction of the height, size in pixels at 1080 wide. */
const LOOK: Record<string, { y: number; size: number; box?: boolean }> = {
  caption: { y: 0.7, size: 64 },
  keyword: { y: 0.42, size: 120 },
  depth_text: { y: 0.3, size: 190 },
  neon_word: { y: 0.3, size: 170 },
  chip: { y: 0.2, size: 44, box: true },
  counter: { y: 0.45, size: 150 },
  card: { y: 0.55, size: 54, box: true },
};

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const color = (v: unknown, d: string) => (typeof v === 'string' && /^(#[0-9a-f]{6}|[a-z]+)$/i.test(v) ? v.replace('#', '0x') : d);

function elements(t: Timeline, inp: Inputs, warnings: string[]) {
  const out: string[] = [];
  const k = t.format.width / 1080;
  let behind = 0;
  for (const e of t.elements) {
    if (!e.text.trim()) {
      if (!['scene', 'phone_mockup'].includes(e.type)) continue;
      warnings.push(`${e.type} "${e.id}" has no renderer yet and was left out.`);
      continue;
    }
    const look = LOOK[e.type] ?? LOOK.caption;
    if (!LOOK[e.type]) warnings.push(`${e.type} "${e.id}" is drawn as plain text for now.`);
    if (e.layer === 'behind_person') behind++;
    const p = e.props;
    const size = Math.round(num(p.size, look.size) * k);
    const y = Math.min(0.95, Math.max(0.02, num(p.y, look.y)));
    const devanagari = /[ऀ-ॿ]/.test(e.text) && inp.fonts.devanagari;
    const text = p.uppercase === true ? e.text.toUpperCase() : e.text;
    const opts = [
      `fontfile=${q(devanagari ? inp.fonts.devanagari! : inp.fonts.latin)}`,
      `textfile=${q(inp.textFile(e.id, text))}`,
      'expansion=none',
      `fontsize=${size}`,
      `fontcolor=${color(p.color, 'white')}`,
      `x=${q(p.x === undefined ? '(w-text_w)/2' : `w*${f(num(p.x, 0.5))}-text_w/2`)}`,
      `y=${q(`h*${f(y)}-text_h/2`)}`,
      `borderw=${Math.max(2, Math.round(size / 18))}`,
      'bordercolor=black@0.55',
      `enable=${between(e.start, e.end)}`,
    ];
    if (look.box || p.box === true) opts.push('box=1', `boxcolor=${color(p.box_color, 'black')}@0.55`, `boxborderw=${Math.round(size * 0.45)}`);
    out.push(`drawtext=${opts.join(':')}`);
  }
  if (behind) warnings.push(`${behind} element(s) set behind the person are drawn in front for now; renders don't use the person masks yet.`);
  return out;
}

// ---- Sound ----

function voiceAndSfx(t: Timeline, plan: Plan, inp: Inputs) {
  const lines: string[] = [];
  const shots = t.shots.map((s, i) => {
    const id = s.media_id ?? t.source.media_id;
    const d = s.src_out - s.src_in;
    if (!inp.media[id].hasAudio) return `anullsrc=r=48000:cl=stereo,atrim=duration=${f(d)}[a${i}]`;
    return `[${plan.mediaIndex[id]}:a]atrim=start=${f(s.src_in)}:end=${f(s.src_out)},asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`;
  });
  lines.push(...shots);
  lines.push(`${t.shots.map((_, i) => `[a${i}]`).join('')}concat=n=${t.shots.length}:v=0:a=1[voice0]`);
  // Voice: rumble out, then a gentle compressor (about -18 dB threshold, 3:1).
  lines.push('[voice0]highpass=f=80,acompressor=threshold=0.125:ratio=3:attack=5:release=120:makeup=1.5[voicec]');
  const cues = t.sfx.filter((c) => plan.sfxIndex[c.sfx_id] !== undefined);
  if (!cues.length) {
    lines.push(`[voicec]apad,atrim=duration=${f(plan.duration)}[mix]`);
    return lines;
  }
  lines.push('[voicec]asplit=2[voice][key]');
  const trim = (s?: number) => (s ? `atrim=duration=${f(s)},afade=t=out:st=${f(Math.max(0, s - 0.05))}:d=${f(Math.min(0.05, s))},` : '');
  cues.forEach((c, k) => {
    const ms = c.t * 1000 + c.offset_ms;
    const shift = ms >= 0 ? `adelay=delays=${Math.round(ms)}:all=1` : `atrim=start=${f(-ms / 1000)},asetpts=PTS-STARTPTS`;
    lines.push(`[${plan.sfxIndex[c.sfx_id]}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${f(c.db, 2)}dB,${trim(c.trim_s)}${shift}[s${k}]`);
  });
  lines.push(`${cues.map((_, k) => `[s${k}]`).join('')}amix=inputs=${cues.length}:normalize=0:duration=longest[sfxbus]`);
  // Ducking: the voice keys a compressor on the SFX bus, so effects dip while someone talks.
  lines.push('[sfxbus][key]sidechaincompress=threshold=0.05:ratio=6:attack=5:release=250[sfxd]');
  lines.push(`[voice][sfxd]amix=inputs=2:normalize=0:duration=first,apad,atrim=duration=${f(plan.duration)}[mix]`);
  return lines;
}

const ln = (t: Timeline) => `I=${f(t.loudness.target_lufs, 1)}:TP=${f(t.loudness.true_peak, 1)}:LRA=11`;

/** Pass 1: the audio graph alone, measured by loudnorm (JSON in stderr). */
export function audioArgs(t: Timeline, inp: Inputs) {
  const plan = planInputs(t, inp);
  const graph = [...voiceAndSfx(t, plan, inp), `[mix]loudnorm=${ln(t)}:print_format=json[aout]`].join(';');
  return { plan, args: ['-hide_banner', '-nostats', ...plan.inputs.flatMap((p) => ['-i', p]), '-filter_complex', graph, '-map', '[aout]', '-f', 'null', '-'] };
}

export function parseLoudnorm(stderr: string): Measured {
  const m = stderr.match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) throw new Error('Loudness measurement failed.');
  const j = JSON.parse(m[0]) as Record<string, string>;
  const pick = (k: string) => (Number.isFinite(Number(j[k])) ? j[k] : k === 'input_i' || k === 'input_thresh' ? '-70' : '0');
  return { input_i: pick('input_i'), input_tp: pick('input_tp'), input_lra: pick('input_lra'), input_thresh: pick('input_thresh'), target_offset: pick('target_offset') };
}

/** Pass 2: the full render. */
export function renderArgs(t: Timeline, inp: Inputs, measured: Measured, settings: RenderSettings, output: string) {
  const plan = planInputs(t, inp);
  const n = t.shots.length;
  const video = [
    ...t.shots.map((_, i) => shotVideo(t, plan, i)),
    `${t.shots.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0[vcat]`,
    `[vcat]${['null', ...grade(t), ...transitions(t), ...elements(t, inp, plan.warnings), `fps=${t.format.fps}`, 'format=yuv420p'].join(',')}[vout]`,
  ];
  const m = measured;
  const audio = [
    ...voiceAndSfx(t, plan, inp),
    `[mix]loudnorm=${ln(t)}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000[aout]`,
  ];
  const final = settings.type === 'final';
  const args = [
    '-hide_banner', '-nostats', '-y',
    ...plan.inputs.flatMap((p) => ['-i', p]),
    '-filter_complex', [...video, ...audio].join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', final ? 'medium' : 'veryfast', '-crf', final ? '18' : '23', '-pix_fmt', 'yuv420p', '-r', String(t.format.fps),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-t', f(plan.duration),
    '-movflags', '+faststart',
    '-progress', 'pipe:1',
    output,
  ];
  return { plan, args };
}

/** Pacing numbers the report needs, straight from the timeline. */
export function pacing(t: Timeline) {
  const lengths = shotTimes(t).map((s) => s.end - s.start).sort((a, b) => a - b);
  const duration = timelineDuration(t);
  const mid = lengths.length >> 1;
  const median = lengths.length % 2 ? lengths[mid] : (lengths[mid - 1] + lengths[mid]) / 2;
  return { shots: lengths.length, cuts_per_min: +((Math.max(0, lengths.length - 1) / Math.max(duration, 0.001)) * 60).toFixed(2), median_shot_s: +median.toFixed(3) };
}
