import type { AspectRatio, Clip, MediaItem } from '../types';
import { captions, clipFromMedia, effects, reorder, retime, shots, videoLength } from './autoEdit';
import { CAPTION_PRESETS } from './captions';
import { START_FX, type StartFxId } from './startFx';
import { clamp, round } from './utils';

export interface CommandResult {
  reply: string;
  clips?: Clip[];
  aspect?: AspectRatio;
  undo?: boolean;
  /** A new opening effect; null takes it off. */
  startFx?: StartFxId | null;
}

interface Context {
  music: MediaItem[];
  sfx: MediaItem[];
}

export const SUGGESTIONS = ['Make it faster', 'Bolder captions', 'New opening shot', 'More zooms', 'Shuffle the shots', 'Make it 12 seconds'];

const secs = (n: number) => `${round(n, 1)}s`;

/** Turns a plain request into an edit. Keyword rules, checked top to bottom. */
export function runRequest(text: string, clips: Clip[], { music, sfx }: Context): CommandResult {
  const q = text.toLowerCase();
  const has = (...words: string[]) => words.some((w) => new RegExp(`\\b${w}`).test(q));
  const removing = has('no ', 'remove', 'delete', 'without', 'drop', 'lose', 'turn off', 'less');
  const list = shots(clips);
  const was = videoLength(clips);

  const paced = (f: number): CommandResult => {
    const next = retime(clips, () => f);
    return { clips: next, reply: `Done. It went from ${secs(was)} to ${secs(videoLength(next))}, and everything still lines up.` };
  };

  if (has('undo', 'go back', 'revert')) return { undo: true, reply: 'Undone.' };
  if (!list.length) return { reply: 'There are no shots to change. Make a reel first.' };

  if (has('square')) return { aspect: '1:1', reply: 'Switched to square.' };
  if (has('landscape', 'wide', 'youtube')) return { aspect: '16:9', reply: 'Switched to landscape.' };
  if (has('vertical', 'portrait')) return { aspect: '9:16', reply: 'Switched to vertical.' };

  const target = q.match(/(\d+(?:\.\d+)?)\s*(?:s\b|sec)/);
  if (target) {
    const goal = clamp(Number(target[1]), 3, 90);
    const next = retime(clips, () => goal / was);
    const got = videoLength(next);
    return {
      clips: next,
      reply: Math.abs(got - goal) < 0.3 ? `It’s now ${secs(got)}.` : `I got it to ${secs(got)}. Some clips don’t have enough footage to reach ${secs(goal)}.`,
    };
  }

  if (has('caption', 'text', 'subtitle', 'title')) {
    const current = clips.filter((c) => c.track === 'text');
    if (removing) return { clips: clips.filter((c) => c.track !== 'text'), reply: 'Captions are gone.' };
    if (has('bigger', 'larger', 'smaller')) {
      const f = has('smaller') ? 0.8 : 1.25;
      const size = (c: Clip) => ({ ...c, transform: { ...c.transform, scale: c.transform.scale * f }, keyframes: c.keyframes.map((k) => ({ ...k, value: { ...k.value, scale: k.value.scale * f } })) });
      return { clips: clips.map((c) => (c.track === 'text' ? size(c) : c)), reply: `Captions are ${f > 1 ? 'bigger' : 'smaller'}.` };
    }
    const style = CAPTION_PRESETS.find((s) => has(s.id, s.name.toLowerCase())) ?? CAPTION_PRESETS.find((s) => s.id === 'punch')!;
    if (!current.length && list.some((c) => c.videoUrl)) return { reply: 'Switch to editing mode and open Text to generate captions from speech.' };
    if (!current.length) return { clips: [...clips, ...captions(was, style.id)], reply: `Added captions in ${style.name}. Open Fine-tune to change the words.` };
    return { clips: clips.map((c) => (c.track === 'text' ? { ...c, captionStyle: style.id } : c)), reply: `Captions now use ${style.name}.` };
  }

  if (has('opening', 'opener', 'hook', 'start with', 'first shot', 'intro')) {
    if (list.length < 2) return { reply: 'There’s only one shot, so there’s nothing else to open with.' };
    // Bring the next shot of different footage to the front.
    const i = Math.max(1, list.findIndex((c) => c.name !== list[0].name));
    const ids = [list[i], ...list.filter((_, k) => k !== i)].map((c) => c.id);
    return { clips: reorder(clips, ids), reply: `It now opens on “${list[i].name}”.` };
  }
  if (has('shuffle', 'reorder', 'remix', 'mix it', 'mix up')) {
    const ids = list.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return { clips: reorder(clips, ids), reply: `Shuffled all ${ids.length} shots.` };
  }

  if (has('zoom')) {
    if (removing) return { clips: clips.map((c) => (c.track === 'video' ? { ...c, keyframes: [] } : c)), reply: 'Took the zooms out.' };
    const zoomed = clips.map((c) =>
      c.track === 'video'
        ? { ...c, keyframes: [{ t: 0, value: c.transform }, { t: c.duration * 0.95, value: { ...c.transform, scale: c.transform.scale * 1.2 } }] }
        : c,
    );
    return { clips: zoomed, reply: 'Every shot now pushes in.' };
  }

  if (has('sound effect', 'sfx', 'effects')) {
    const bare = clips.filter((c) => c.track !== 'fx');
    if (removing) return { clips: bare, reply: 'Sound effects are gone.' };
    return { clips: [...bare, ...effects(bare, sfx, was)], reply: 'Added sound effects on the cuts.' };
  }

  if (has('music', 'song', 'audio')) {
    const current = clips.find((c) => c.track === 'audio');
    if (removing) return { clips: clips.filter((c) => c.track !== 'audio'), reply: 'Music is gone.' };
    if (has('loud', 'up', 'quiet', 'down', 'soft')) {
      const by = has('loud', 'up') ? 0.2 : -0.2;
      const vol = (v: number) => clamp(v + by, 0, 1);
      return { clips: clips.map((c) => (c.track === 'audio' ? { ...c, volume: vol(c.volume) } : c)), reply: `Music is ${by > 0 ? 'louder' : 'quieter'}.` };
    }
    const next = music[(music.findIndex((m) => m.name === current?.name) + 1) % music.length];
    if (!next) return { reply: 'There’s no music in your library yet.' };
    const track = { ...clipFromMedia(next, 0, Math.min(was, next.duration)), volume: 0.8 };
    return { clips: [...clips.filter((c) => c.track !== 'audio'), track], reply: `Music is now “${next.name}”.` };
  }

  const named = START_FX.find((f) => has(f.name.toLowerCase(), f.id.replace('-', ' ')));
  if (named || has('transition', 'effect', 'intro', 'opening')) {
    if (removing) return { startFx: null, reply: 'The opening effect is gone.' };
    const pick = named ?? START_FX[Math.floor(Math.random() * START_FX.length)];
    return { startFx: pick.id, reply: `Your reel now opens with ${pick.name}.` };
  }

  if (has('fast', 'quick', 'snapp', 'punch', 'energ', 'speed up')) return paced(0.75);
  if (has('short', 'tight', 'trim')) return paced(0.8);
  if (has('slow', 'calm', 'cinematic', 'relax', 'long', 'breathe')) return paced(1.3);

  return { reply: 'I can’t do that one yet. I can change pace, length, captions, zooms, the opening effect, music and shot order.' };
}
