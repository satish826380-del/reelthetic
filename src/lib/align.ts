import type { Word } from '../types';

export interface Stretch {
  start: number;
  end: number;
}

/** Stretches of the audio loud enough to be someone speaking, with short breaths bridged. */
export function voiced(audio: Float32Array, rate: number): Stretch[] {
  const hop = Math.round(rate * 0.02);
  const level: number[] = [];
  for (let i = 0; i + hop <= audio.length; i += hop) {
    let sum = 0;
    for (let k = i; k < i + hop; k++) sum += audio[k] * audio[k];
    level.push(Math.sqrt(sum / hop));
  }
  const sorted = [...level].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  const quiet = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
  const gate = Math.max(0.005, quiet + (loud - quiet) * 0.12);
  const out: Stretch[] = [];
  level.forEach((l, i) => {
    if (l < gate) return;
    const t = (i * hop) / rate;
    const last = out[out.length - 1];
    if (last && t - last.end < 0.25) last.end = t + hop / rate;
    else out.push({ start: t, end: t + hop / rate });
  });
  return out.filter((s) => s.end - s.start >= 0.12);
}

/** The speech cut into pieces of at most `longest` seconds, at the speaker's pauses. */
export function pieces(voice: Stretch[], total: number, longest: number): Stretch[] {
  const out: Stretch[] = [];
  for (const v of voice) {
    const last = out[out.length - 1];
    if (last && v.end - last.start <= longest) last.end = v.end;
    else for (let s = v.start; s < v.end; s += longest) out.push({ start: s, end: Math.min(v.end, s + longest) });
  }
  return out.map((p) => ({ start: Math.max(0, p.start - 0.15), end: Math.min(total, p.end + 0.15) }));
}

/** Roughly how long a word takes to say: its syllables, plus a beat. */
function weight(w: string) {
  const l = w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return (l.match(/[aeiouy]+/g)?.length ?? Math.ceil(l.length / 3)) + 0.6;
}

/**
 * Times the words said in one stretch of speech, which came without timing (the Hinglish model
 * gives none): they're laid over the moments a voice is actually heard there, by length, so
 * pauses stay pauses.
 */
export function spread(texts: string[], piece: Stretch, voice: Stretch[]): Word[] {
  if (!texts.length) return [];
  let heard = voice.map((v) => ({ start: Math.max(v.start, piece.start), end: Math.min(v.end, piece.end) })).filter((v) => v.end - v.start > 0.05);
  if (!heard.length) heard = [piece];
  const speech = heard.reduce((n, v) => n + v.end - v.start, 0);
  const clock = (s: number) => {
    for (const v of heard) {
      if (s <= v.end - v.start) return v.start + s;
      s -= v.end - v.start;
    }
    return heard[heard.length - 1].end;
  };
  const weights = texts.map(weight);
  const sum = weights.reduce((n, w) => n + w, 0);
  let said = 0;
  return texts.map((text, i) => {
    const start = clock((said / sum) * speech);
    said += weights[i];
    return { text, start, end: Math.max(start + 0.05, clock((said / sum) * speech)) };
  });
}
