import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from 'mediabunny';
import type { Clip, Track } from '../types';
import { end } from './clips';
import { LEVEL, fxSound, type StartFxId } from './startFx';
import { fileFor } from './upload';

const RATE = 48000;
const LOOP = 16;
const muted = (tracks: Track[], c: Clip) => !!tracks.find((t) => t.id === c.track)?.muted;

/* ---------- Sample sounds. Synthesised, so nothing has to be licensed or shipped. ---------- */

function noise(ctx: BaseAudioContext, seconds: number) {
  const b = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = ctx.createBufferSource();
  n.buffer = b;
  return n;
}

function hit(ctx: OfflineAudioContext, at: number, from: number, to: number, length: number, level: number) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
  g.gain.setValueAtTime(level, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + length);
  o.connect(g).connect(ctx.destination);
  o.start(at);
  o.stop(at + length);
}

function sweep(ctx: OfflineAudioContext, length: number, type: BiquadFilterType, from: number, to: number, shape: [number, number][]) {
  const n = noise(ctx, length);
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  f.type = type;
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(from, 0);
  f.frequency.exponentialRampToValueAtTime(to, length);
  g.gain.setValueAtTime(0.0001, 0);
  shape.forEach(([t, v]) => g.gain.linearRampToValueAtTime(v, t * length));
  n.connect(f).connect(g).connect(ctx.destination);
  n.start();
}

const CHORDS: Record<string, number[][]> = {
  'Low Tide': [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
  Halogen: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]],
  'Slow Roads': [[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]],
};
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A 16-second loop at 120bpm, the tempo the auto-editor cuts to. */
function music(ctx: OfflineAudioContext, name: string) {
  const chords = CHORDS[name] ?? CHORDS['Low Tide'];
  const drums = name !== 'Slow Roads';
  for (let bar = 0; bar < LOOP / 2; bar++) {
    const t = bar * 2;
    const chord = chords[Math.floor(bar / 2) % chords.length];
    const pad = ctx.createBiquadFilter();
    const g = ctx.createGain();
    pad.type = 'lowpass';
    pad.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.25);
    g.gain.linearRampToValueAtTime(0.0001, t + 2);
    pad.connect(g).connect(ctx.destination);
    for (const [i, m] of [chord[0] - 12, ...chord].entries()) {
      const o = ctx.createOscillator();
      o.type = i ? 'sawtooth' : 'triangle';
      o.frequency.value = hz(m);
      o.detune.value = i * 4;
      o.connect(pad);
      o.start(t);
      o.stop(t + 2);
    }
    for (let k = 0; k < 8; k++) {
      const note = chord[k % 3] + (k % 4 === 3 ? 24 : 12);
      hit(ctx, t + k * 0.25, hz(note), hz(note), 0.3, 0.05);
      if (!drums) continue;
      if (k % 2 === 0) hit(ctx, t + k * 0.25, 130, 42, 0.28, 0.32);
      else {
        const n = noise(ctx, 0.05);
        const f = ctx.createBiquadFilter();
        const v = ctx.createGain();
        f.type = 'highpass';
        f.frequency.value = 7000;
        v.gain.value = 0.05;
        n.connect(f).connect(v).connect(ctx.destination);
        n.start(t + k * 0.25);
      }
    }
  }
}

function synth(clip: Clip): Promise<AudioBuffer> {
  if (clip.track === 'audio') {
    const ctx = new OfflineAudioContext(2, LOOP * RATE, RATE);
    music(ctx, clip.name);
    return ctx.startRendering();
  }
  const d = clip.sourceDuration ?? 1;
  const ctx = new OfflineAudioContext(2, Math.ceil(d * RATE), RATE);
  if (clip.name === 'Impact') {
    hit(ctx, 0, 110, 32, d, 0.8);
    sweep(ctx, 0.3, 'lowpass', 900, 100, [[0.02, 0.5], [1, 0]]);
  } else if (clip.name === 'Riser') sweep(ctx, d, 'bandpass', 250, 5500, [[0.95, 0.5], [1, 0]]);
  else if (clip.name === 'Surf') sweep(ctx, d, 'lowpass', 500, 700, [[0.4, 0.3], [1, 0]]);
  else if (clip.name === 'Shutter') {
    sweep(ctx, 0.05, 'highpass', 2500, 2500, [[0.1, 0.5], [1, 0]]);
    hit(ctx, 0.09, 1400, 500, 0.05, 0.25);
  } else sweep(ctx, d, 'bandpass', 500, 2600, [[0.45, 0.55], [1, 0]]);
  return ctx.startRendering();
}

/* ---------- Loading ---------- */

const cache = new Map<string, Promise<AudioBuffer | null>>();

/** Whole sound behind a music or effect clip. */
function soundOf(clip: Clip): Promise<AudioBuffer | null> {
  const key = clip.audioUrl ?? `${clip.track}:${clip.name}`;
  let hitOrMiss = cache.get(key);
  if (!hitOrMiss) {
    hitOrMiss = clip.audioUrl
      ? fetch(clip.audioUrl).then((r) => r.arrayBuffer()).then((b) => new OfflineAudioContext(2, 1, RATE).decodeAudioData(b)).catch(() => null)
      : synth(clip);
    cache.set(key, hitOrMiss);
  }
  return hitOrMiss;
}

/** Just the stretch of a video's sound that a clip uses, so long files stay cheap. Null if it has none. */
async function videoSound(clip: Clip): Promise<AudioBuffer | null> {
  const file = fileFor(clip.videoUrl!);
  if (!file) return null;
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return null;
    const from = clip.inPoint;
    const to = from + clip.duration * clip.speed;
    let out: AudioBuffer | null = null;
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(from, to)) {
      out ??= new AudioBuffer({ numberOfChannels: Math.min(2, buffer.numberOfChannels), length: Math.ceil((to - from) * buffer.sampleRate), sampleRate: buffer.sampleRate });
      const at = Math.round((timestamp - from) * buffer.sampleRate);
      for (let ch = 0; ch < out.numberOfChannels; ch++) {
        const data = buffer.getChannelData(ch);
        const part = at < 0 ? data.subarray(-at) : data;
        if (at < out.length && part.length) out.copyToChannel(part as Float32Array<ArrayBuffer>, ch, Math.max(0, at));
      }
    }
    return out;
  } finally {
    input.dispose();
  }
}

/** Everything audible, mixed to one buffer that lines up with the timeline. */
export async function mixdown(clips: Clip[], tracks: Track[], total: number, rate = RATE, channels = 2, startFx: StartFxId | null = null): Promise<AudioBuffer | null> {
  const ctx = new OfflineAudioContext(channels, Math.max(1, Math.ceil(total * rate)), rate);
  let any = false;
  // The opening effect's sound, its hit on the effect's.
  const fx = startFx && clips.some((c) => c.track === 'video') ? fxSound(startFx) : null;
  if (fx) {
    any = true;
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = fx.buffer;
    gain.gain.value = LEVEL;
    node.connect(gain).connect(ctx.destination);
    node.start(Math.max(0, fx.at), Math.max(0, -fx.at));
  }
  for (const c of clips) {
    if (c.track === 'text' || muted(tracks, c) || c.volume === 0 || (c.track === 'video' && !c.videoUrl)) continue;
    const buffer = c.track === 'video' ? await videoSound(c) : await soundOf(c);
    if (!buffer) continue;
    any = true;
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = buffer;
    node.playbackRate.value = c.speed;
    gain.gain.value = c.volume;
    node.connect(gain).connect(ctx.destination);
    const offset = c.track === 'video' ? 0 : c.inPoint;
    if (c.track === 'audio' && !c.audioUrl) node.loop = true;
    node.start(c.start, node.loop ? offset % LOOP : offset);
    node.stop(end(c));
  }
  if (!any) return null;
  const out = await ctx.startRendering();
  // Several loud sounds at once can overshoot, which would crackle. Turn the whole mix down to fit.
  const sides = Array.from({ length: out.numberOfChannels }, (_, i) => out.getChannelData(i));
  let loudest = 0;
  for (const side of sides) for (const v of side) loudest = Math.max(loudest, Math.abs(v));
  if (loudest > 0.98) for (const side of sides) for (let i = 0; i < side.length; i++) side[i] *= 0.98 / loudest;
  return out;
}

/* ---------- Preview ---------- */

let ctx: AudioContext | null = null;
let master: GainNode;
let nodes: AudioBufferSourceNode[] = [];
let run = 0;

export function stopSound() {
  run++;
  nodes.forEach((n) => n.stop());
  nodes = [];
}

export function setSoundVolume(v: number) {
  if (ctx) master.gain.value = v;
}

/** Starts music and effects from the playhead. Video clips play their own sound. */
export async function startSound(clips: Clip[], tracks: Track[], volume: number, now: () => number, startFx: StartFxId | null = null) {
  stopSound();
  const mine = run;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  master.gain.value = volume;
  void ctx.resume();
  // The opening effect's sound, when playing from where it can still be heard.
  const fx = startFx && clips.some((c) => c.track === 'video') ? fxSound(startFx) : null;
  const t = now();
  if (fx && t < fx.at + fx.buffer.duration) {
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = fx.buffer;
    gain.gain.value = LEVEL;
    node.connect(gain).connect(master);
    node.start(ctx.currentTime + Math.max(0, fx.at - t), Math.max(0, t - fx.at));
    nodes.push(node);
  }
  for (const c of clips) {
    if ((c.track !== 'audio' && c.track !== 'fx') || muted(tracks, c)) continue;
    void soundOf(c).then((buffer) => {
      const t = now();
      if (!buffer || mine !== run || t >= end(c)) return;
      const node = ctx!.createBufferSource();
      const gain = ctx!.createGain();
      node.buffer = buffer;
      node.playbackRate.value = c.speed;
      node.loop = c.track === 'audio' && !c.audioUrl;
      gain.gain.value = c.volume;
      node.connect(gain).connect(master);
      const into = Math.max(0, t - c.start);
      const offset = c.inPoint + into * c.speed;
      const at = ctx!.currentTime + Math.max(0, c.start - t);
      node.start(at, node.loop ? offset % LOOP : offset);
      node.stop(at + c.duration - into);
      nodes.push(node);
    });
  }
}
