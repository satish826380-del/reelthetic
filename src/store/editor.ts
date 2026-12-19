import { create } from 'zustand';
import { highlightPreview } from '../lib/motionStyles';
import * as mock from '../data/mock';
import { autoEdit, clipFromMedia, type AutoOptions } from '../lib/autoEdit';
import { runRequest } from '../lib/commands';
import { useJobs } from './jobs';
import type { StartFxId } from '../lib/startFx';
import {
  MIN_CLIP, cutTimeline, end, identity, keyframeNear, nearestFree, packVideo, pushRight, settle, splitClip, splitVideo, totalDuration,
  transformAt, upsertKeyframe,
} from '../lib/clips';
import { FPS, clamp, uid } from '../lib/utils';
import type {
  AspectRatio, CaptionStyle, Clip, MediaItem, Message, Mode, Reference, SidebarTab, Tool, Track, TrackType, Transcript, Transform,
} from '../types';

export const ZOOM = { min: 20, max: 240 };
const HISTORY_LIMIT = 100;

/** Auto uses the whole of the user's own footage, up to this many seconds. */
export const LONGEST_REEL = 150;

interface EditorState {
  mode: Mode;
  /** Below 1280px the inspector is an overlay, opened from the timeline toolbar. */
  inspectorOpen: boolean;
  captionTab: 'Text' | 'Styles' | 'Adjust';
  length: number;
  options: AutoOptions;
  /** Media the auto-editor should leave out. */
  excluded: string[];
  generating: boolean;
  messages: Message[];

  projectName: string;
  aspect: AspectRatio;
  /** The effect the reel opens with, or none. */
  startFx: StartFxId | null;
  tab: SidebarTab;

  clips: Clip[];
  tracks: Track[];
  media: MediaItem[];
  /** What's said in each imported video or voiceover, by media id, in that file's own time. See lib/transcript.ts. */
  transcripts: Record<string, Transcript>;
  references: Reference[];
  activeRefId: string | null;
  selectedId: string | null;
  /**
   * Small, easy-to-seek copies of uploaded videos (540p H.264, a keyframe every second), by the original's URL.
   * Only the preview plays these; export always reads the original. Kept out of undo history.
   */
  proxies: { src: string; proxy: string }[];
  /** Proxies being made, 0-1, by the original's URL. */
  proxyProgress: Record<string, number>;

  playhead: number;
  playing: boolean;
  volume: number;

  zoom: number;
  tool: Tool;
  snapping: boolean;
  magnetic: boolean;
  snapLine: number | null;

  past: Clip[][];
  future: Clip[][];
  toast: { id: string; text: string } | null;

  set: (patch: Partial<EditorState>) => void;
  notify: (text: string) => void;
  select: (id: string | null) => void;
  seek: (t: number) => void;
  step: (frames: number) => void;
  togglePlay: () => void;
  setZoom: (z: number) => void;
  toggleMagnetic: () => void;
  toggleTrack: (id: TrackType, key: 'muted' | 'locked' | 'hidden') => void;

  undo: () => void;
  redo: () => void;

  addMediaToTimeline: (item: MediaItem, at?: number) => void;
  addCaption: (style: CaptionStyle) => void;
  updateClip: (id: string, patch: Partial<Clip>, tag?: string) => void;
  setTransform: (id: string, patch: Partial<Transform>, tag?: string) => void;
  setSpeed: (id: string, speed: number) => void;
  toggleKeyframe: (id: string) => void;
  moveClip: (id: string, start: number, tag: string) => void;
  trimClip: (id: string, edge: 'left' | 'right', time: number, tag: string) => void;
  settleClip: (id: string, tag: string, originalTrim?: Clip) => void;
  split: (id: string, at: number) => void;
  splitAtPlayhead: () => void;
  removeClip: (id: string) => void;
  cutCaption: (id: string) => void;
  cutRange: (from: number, to: number) => boolean;
  applyMotion: (source: string, motion?: Clip['motion']) => boolean;

  /** Makes a cut; with the user's own footage, captions from speech in `look`, before the reel is shown. */
  generate: (look?: { style: CaptionStyle; color?: string } | null) => void;
  ask: (text: string) => string;
  toggleFootage: (id: string) => void;

  /** Adds the user's own files to the library and the timeline, as one undo step. */
  importMedia: (items: MediaItem[]) => void;
  /** Swaps every caption for a new set. */
  setCaptions: (captions: Clip[]) => void;
  styleCaptions: (patch: Partial<Clip>) => void;
  /** Moves captions up or down to `y` (% of the frame from their style's spot): one, or all of them. */
  placeCaptions: (y: number, id?: string) => void;
  /** Sets the same position, size, turn or opacity on every caption, keeping the rest of each. */
  transformCaptions: (patch: Partial<Transform>, tag?: string) => void;
  /** Takes a file out of the library, and every clip cut from it off the timeline. */
  removeMedia: (id: string) => void;
  /** Picks the effect the reel opens with, and plays the opening to show it. */
  setStartFx: (id: StartFxId | null) => void;
  addReference: (ref: Reference) => void;
  renameReference: (id: string, title: string) => void;
  removeReference: (id: string) => void;
  pinReference: (id: string) => void;
  applyReference: (id: string) => void;
}

/** Consecutive edits with the same tag collapse into one undo step. */
let lastTag = '';
let lastEdit = 0;

export const useEditor = create<EditorState>()((set, get) => {
  function edit(recipe: (clips: Clip[]) => Clip[], tag = '') {
    const { clips, past } = get();
    const next = recipe(clips);
    if (next === clips) return;
    const now = Date.now();
    const merge = tag !== '' && tag === lastTag && (tag.startsWith('gesture:') || now - lastEdit < 800);
    lastTag = tag;
    lastEdit = now;
    set({
      clips: next,
      future: [],
      past: merge ? past : [...past.slice(1 - HISTORY_LIMIT), clips],
      playhead: Math.min(get().playhead, totalDuration(next)),
    });
  }

  const patch = (id: string, fn: (c: Clip) => Clip) => (clips: Clip[]) => clips.map((c) => (c.id === id ? fn(c) : c));
  const find = (id: string) => get().clips.find((c) => c.id === id);
  const locked = (track: TrackType) => !!get().tracks.find((t) => t.id === track)?.locked;
  const lockedTracks = () => get().tracks.filter((t) => t.locked).map((t) => t.id);
  const refused = (track: TrackType) => {
    if (!locked(track)) return false;
    get().notify(`The ${get().tracks.find((t) => t.id === track)!.name} track is locked`);
    return true;
  };

  function insert(clip: Clip) {
    if (refused(clip.track)) return;
    edit((clips) => settle([...clips, { ...clip, start: nearestFree(clips, clip) }], clip.id, get().magnetic));
    set({ selectedId: clip.id });
  }

  function travel(from: 'past' | 'future') {
    const { past, future, clips, selectedId, playhead } = get();
    const stack = from === 'past' ? past : future;
    const next = stack[stack.length - 1];
    if (!next) return;
    lastTag = '';
    set({
      clips: next,
      past: from === 'past' ? past.slice(0, -1) : [...past, clips],
      future: from === 'past' ? [...future, clips] : future.slice(0, -1),
      selectedId: next.some((c) => c.id === selectedId) ? selectedId : null,
      playhead: Math.min(playhead, totalDuration(next)),
    });
  }

  const say = (from: Message['from'], text: string): Message => ({ id: uid('msg'), from, text });

  const ownFootage = () => get().media.some((m) => m.videoUrl && !get().excluded.includes(m.id));

  function makeCut(seed: number): Clip[] {
    const { media, excluded, references, activeRefId, length, options } = get();
    const brief = {
      footage: media.filter((m) => m.kind === 'video' && !excluded.includes(m.id)),
      music: media.find((m) => m.kind === 'audio' && !!m.audioUrl),
      sfx: media.filter((m) => m.kind === 'fx'),
      reference: references.find((r) => r.id === activeRefId) ?? null,
      // Someone's own video is used whole, up to the limit; the length setting is for samples.
      length: ownFootage()
        ? Math.min(LONGEST_REEL, media.filter((m) => m.videoUrl && !excluded.includes(m.id)).reduce((n, m) => n + m.duration, 0))
        : length,
      // The script for sample footage means nothing on the user's own.
      options: { ...options, captions: options.captions && !ownFootage() },
    };
    return autoEdit(brief, seed);
  }

  return {
    mode: 'auto',
    inspectorOpen: false,
    captionTab: 'Text',
    length: 15,
    // Sound effects only when asked for: on someone talking they get in the way.
    options: { captions: true, beats: true, zooms: true, sfx: false },
    excluded: [],
    generating: false,
    messages: [say('app', 'Here’s a first cut of your footage. Tell me what to change.')],

    projectName: mock.PROJECT_NAME,
    aspect: '9:16',
    startFx: null,
    tab: 'media',
    clips: mock.clips,
    tracks: mock.tracks,
    media: mock.media,
    transcripts: {},
    references: mock.references,
    activeRefId: 'r1',
    selectedId: null,
    proxies: [],
    proxyProgress: {},
    playhead: 4.4,
    playing: false,
    volume: 0.8,
    zoom: 64,
    tool: 'select',
    snapping: true,
    magnetic: true,
    snapLine: null,
    past: [],
    future: [],
    toast: null,

    set: (p) => set(p),
    notify: (text) => set({ toast: { id: uid('toast'), text } }),
    select: (selectedId) => set({ selectedId }),
    seek: (t) => set({ playhead: clamp(t, 0, totalDuration(get().clips)) }),
    step: (frames) => {
      set({ playing: false });
      get().seek((Math.round(get().playhead * FPS) + frames) / FPS);
    },
    togglePlay: () => {
      const { playing, playhead, clips } = get();
      const total = totalDuration(clips);
      if (total === 0) return;
      set({ playing: !playing, playhead: !playing && playhead >= total - 0.02 ? 0 : playhead });
    },
    setZoom: (z) => set({ zoom: clamp(z, ZOOM.min, ZOOM.max) }),
    toggleMagnetic: () => {
      const magnetic = !get().magnetic;
      set({ magnetic });
      if (magnetic && !locked('video')) {
        const packed = packVideo(get().clips);
        if (packed.some((c, i) => Math.abs(c.start - get().clips[i].start) > 1e-4)) edit(() => packed);
      }
    },
    toggleTrack: (id, key) => set({ tracks: get().tracks.map((t) => (t.id === id ? { ...t, [key]: !t[key] } : t)) }),

    undo: () => travel('past'),
    redo: () => travel('future'),

    addMediaToTimeline: (item, at) => {
      const start = at ?? get().playhead;
      // Music stops with the picture, so nothing ends on a black screen.
      const room = totalDuration(get().clips.filter((c) => c.track === 'video')) - start;
      const limit = item.kind === 'audio' && room > 1 ? room : Infinity;
      insert({
        id: uid('clip'), track: item.kind, name: item.name, scene: item.scene, videoUrl: item.videoUrl, audioUrl: item.audioUrl, poster: item.poster,
        start, duration: Math.min(item.duration, limit, item.videoUrl || item.audioUrl ? Infinity : item.kind === 'video' ? 3 : 20), inPoint: 0, sourceDuration: item.duration,
        transform: identity, keyframes: [], speed: 1, volume: 1,
      });
    },
    addCaption: (captionStyle) =>
      insert({
        id: uid('clip'), track: 'text', name: 'Caption', text: 'New caption', captionStyle, start: get().playhead, duration: 2,
        inPoint: 0, transform: identity, keyframes: [], speed: 1, volume: 1,
      }),
    updateClip: (id, p, tag) => {
      const clip = find(id);
      if (!clip || refused(clip.track)) return;
      edit(patch(id, (c) => ({ ...c, ...p })), tag ?? `update:${id}:${Object.keys(p).join()}`);
    },
    setTransform: (id, p, tag) => {
      const clip = find(id);
      if (!clip || refused(clip.track)) return;
      const local = clamp(get().playhead - clip.start, 0, clip.duration);
      edit(
        patch(id, (c) =>
          c.keyframes.length
            ? { ...c, keyframes: upsertKeyframe(c, local, { ...transformAt(c, local), ...p }) }
            : { ...c, transform: { ...c.transform, ...p } },
        ),
        tag ?? `transform:${id}:${Object.keys(p).join()}`,
      );
    },
    setSpeed: (id, speed) => {
      const clip = find(id);
      if (!clip || refused(clip.track) || speed === clip.speed) return;
      const ratio = clip.speed / speed;
      edit((clips) => {
        const next = patch(id, (c) => ({
          ...c,
          speed,
          duration: Math.max(MIN_CLIP, c.duration * ratio),
          keyframes: c.keyframes.map((k) => ({ ...k, t: k.t * ratio })),
        }))(clips);
        return get().magnetic && clip.track === 'video' ? packVideo(next) : pushRight(next, clip.track);
      }, `speed:${id}`);
    },
    toggleKeyframe: (id) => {
      const clip = find(id);
      if (!clip || refused(clip.track)) return;
      const local = get().playhead - clip.start;
      if (local < 0 || local > clip.duration) return get().notify('Move the playhead over this clip to add a keyframe');
      const hit = keyframeNear(clip, local);
      const value = transformAt(clip, local);
      edit(
        patch(id, (c) => {
          if (!hit) return { ...c, keyframes: upsertKeyframe(c, local, value) };
          const keyframes = c.keyframes.filter((k) => k !== hit);
          return { ...c, keyframes, transform: keyframes.length ? c.transform : value };
        }),
      );
    },
    moveClip: (id, start, tag) => edit(patch(id, (c) => ({ ...c, start: Math.max(0, start) })), tag),
    trimClip: (id, edge, time, tag) => {
      const clip = find(id);
      if (!clip) return;
      const free = get().magnetic && clip.track === 'video';
      const minimum = clip.track === 'video' ? 1 / FPS : Math.min(MIN_CLIP, clip.duration);
      const others = get().clips.filter((c) => c.track === clip.track && c.id !== id);
      const mid = clip.start + clip.duration / 2;
      if (edge === 'left') {
        const prev = free ? -Infinity : others.reduce((m, o) => (end(o) <= mid ? Math.max(m, end(o)) : m), 0);
        const source = clip.sourceDuration === undefined ? -Infinity : clip.start - clip.inPoint / clip.speed;
        const start = clamp(time, Math.max(prev, source), end(clip) - minimum);
        const d = start - clip.start;
        if (Math.abs(d) < 1e-6) return;
        edit(
          patch(id, (c) => ({
            ...c,
            start,
            duration: c.duration - d,
            inPoint: Math.max(0, c.inPoint + d * c.speed),
            keyframes: c.keyframes.map((k) => ({ ...k, t: k.t - d })),
            words: c.words?.map((w) => ({ ...w, start: w.start - d, end: w.end - d })),
          })),
          tag,
        );
      } else {
        const next = free ? Infinity : others.reduce((m, o) => (o.start >= mid ? Math.min(m, o.start) : m), Infinity);
        const source = clip.sourceDuration === undefined ? Infinity : clip.start + (clip.sourceDuration - clip.inPoint) / clip.speed;
        const duration = clamp(time, clip.start + minimum, Math.min(next, source)) - clip.start;
        if (Math.abs(duration - clip.duration) < 1e-6) return;
        edit(patch(id, (c) => ({ ...c, duration })), tag);
      }
    },
    settleClip: (id, tag, original) => {
      const clip = find(id);
      const { magnetic } = get();
      if (!original || !clip || clip.track !== 'video') {
        edit((clips) => settle(clips, id, magnetic), tag);
        return;
      }
      // Recompute once from the original bounds so reversing a drag restores the words.
      const delta = original.duration - clip.duration;
      const left = Math.abs(clip.start - original.start) > 1e-6;
      if (delta > 1e-6) {
        const from = left ? original.start : end(clip);
        edit((clips) => cutTimeline(clips.map((c) => c.id === id ? original : c), from, from + delta, magnetic, lockedTracks()), tag);
        set({ playhead: Math.min(totalDuration(get().clips), magnetic || !left ? from : clip.start) });
      } else if (magnetic && delta < -1e-6) {
        const at = left ? original.start : end(original);
        edit((clips) => clips.map((c) => {
          if (c.id === id) return { ...c, start: original.start };
          return c.start >= at - 1e-6 && !locked(c.track) ? { ...c, start: c.start - delta } : c;
        }), tag);
      }
    },
    split: (id, at) => {
      const clip = find(id);
      if (!clip || refused(clip.track)) return;
      if (at < clip.start + 1 / FPS || at > end(clip) - 1 / FPS) return get().notify('Move the playhead at least one frame inside the clip');
      const rightId = uid('clip');
      if (clip.track === 'video') {
        edit((clips) => splitVideo(clips, id, at, rightId, !locked('text')));
      } else {
        const halves = splitClip(clip, at, rightId);
        if (clip.words?.length && halves.some((c) => !c.words?.length)) return get().notify('Split between words or select the video to cut it');
        edit((clips) => clips.flatMap((c) => c.id === id ? halves : [c]));
      }
      set({ selectedId: rightId, playing: false, playhead: at, tool: 'select' });
    },
    splitAtPlayhead: () => {
      const { playhead, clips, selectedId } = get();
      const under = clips.filter((c) => playhead > c.start && playhead < end(c));
      const target = under.find((c) => c.id === selectedId) ?? under.find((c) => c.track === 'video' && !locked('video'));
      if (target) get().split(target.id, playhead);
      else get().notify('Move the playhead over a clip to split it');
    },
    applyMotion: (source, motion) => {
      if (refused('video')) return false;
      const matches = (c: Clip) => c.track === 'video' && c.videoUrl === source;
      const shots = get().clips.filter(matches).sort((a, b) => a.start - b.start);
      if (!shots.length) return false;
      const preview = motion && highlightPreview(shots, motion.moments);
      if (motion && preview === undefined) return false;
      edit((clips) => clips.map((c) => matches(c) ? { ...c, motion } : c));
      set({ playing: false, playhead: preview ?? get().playhead });
      return true;
    },
    cutCaption: (id) => {
      const clip = find(id);
      if (clip?.track === 'text' && !refused('text')) get().cutRange(clip.start, end(clip));
    },
    cutRange: (from, to) => {
      if (refused('video')) return false;
      if (!(from >= 0 && to > from && to <= totalDuration(get().clips)) ||
          !get().clips.some((c) => c.track === 'video' && c.start < to && end(c) > from)) {
        get().notify('Select a range containing video');
        return false;
      }
      edit((clips) => cutTimeline(clips, from, to, true, lockedTracks()));
      set({ playing: false, selectedId: null, playhead: Math.min(from, totalDuration(get().clips)) });
      get().notify('Range removed. Undo to restore.');
      return true;
    },
    removeClip: (id) => {
      const clip = find(id);
      if (!clip || refused(clip.track)) return;
      if (clip.track === 'video') {
        edit((clips) => cutTimeline(clips, clip.start, end(clip), get().magnetic, lockedTracks()));
        set({ playhead: Math.min(clip.start, totalDuration(get().clips)) });
      } else edit((clips) => clips.filter((c) => c.id !== id));
      set({ selectedId: null, playing: false });
    },

    generate: async (look) => {
      const { media, excluded, options, clips, past, messages, generating } = get();
      if (generating || useJobs.getState().captions.state === 'running' || !media.some((m) => m.kind === 'video' && !excluded.includes(m.id))) return;
      if (refused('text')) return;
      const speech = look !== null && options.captions && ownFootage();
      const before = clips.find((c) => c.track === 'text');
      lastTag = '';
      useJobs.setState({ captions: { state: 'idle' } });
      set({
        generating: speech,
        playing: false, selectedId: null, playhead: 0,
        past: [...past.slice(1 - HISTORY_LIMIT), clips], future: [],
        clips: makeCut(Date.now() % 100000),
        messages: [...messages, say('app', 'Your new cut is ready. Undo brings the last one back.')].slice(-60),
      });
      if (!speech) return;
      try {
        const { transcribe } = await import('../lib/transcribe');
        await transcribe(look?.style, look?.color, before);
      } catch {
        useJobs.setState({ captions: { state: 'failed', message: 'Couldn’t start transcription. Try again.' } });
      } finally {
        set({ generating: false });
      }
    },
    ask: (text) => {
      const { clips, media, tracks } = get();
      if (get().generating) return 'Hold on, your reel is still being made.';
      const result = runRequest(text, clips, { music: media.filter((m) => m.kind === 'audio'), sfx: media.filter((m) => m.kind === 'fx') });
      let reply = result.reply;
      if (result.undo) {
        if (get().past.length) get().undo();
        else reply = 'There’s nothing to undo.';
      }
      if (result.aspect) set({ aspect: result.aspect });
      if (result.startFx !== undefined) get().setStartFx(result.startFx);
      if (result.clips) {
        const lockedIds = tracks.filter((t) => t.locked).map((t) => t.id);
        const keep = clips.filter((c) => lockedIds.includes(c.track));
        edit(() => [...keep, ...result.clips!.filter((c) => !lockedIds.includes(c.track))]);
        if (lockedIds.length) reply += ' Locked tracks stayed as they were.';
      }
      set({ messages: [...get().messages, say('you', text), say('app', reply)].slice(-60) });
      return reply;
    },
    toggleFootage: (id) => {
      const { excluded } = get();
      set({ excluded: excluded.includes(id) ? excluded.filter((x) => x !== id) : [...excluded, id] });
    },

    importMedia: (items) => {
      const { media, excluded, clips } = get();
      if (useJobs.getState().captions.state === 'failed') useJobs.setState({ captions: { state: 'idle' } });
      const video = items.filter((m) => m.kind === 'video');
      const audio = items.filter((m) => m.kind === 'audio');
      const firstVideo = video.length > 0 && !media.some((m) => m.videoUrl);
      const samples = media.filter((m) => m.kind === 'video' && m.scene).map((m) => m.id);
      // A new video is the one the next reel is made from: the samples, and videos imported before,
      // stay in the library but aren't used until picked again.
      const older = video.length ? media.filter((m) => m.kind === 'video' && m.videoUrl).map((m) => m.id) : [];
      set({ media: [...items, ...media], excluded: [...new Set([...excluded, ...(firstVideo ? samples : []), ...older])] });
      // Someone else's video may be in another language: find out afresh, unless it's Hinglish,
      // which can't be told from Hindi by ear and has to be picked.
      if (video.length && useJobs.getState().language !== 'hinglish') useJobs.setState({ language: 'auto' });
      const fresh = video.length > 0 && !locked('video') && !clips.some((c) => c.videoUrl);
      let next = fresh ? clips.filter((c) => c.audioUrl) : clips;
      const added: Clip[] = [];
      if (!locked('video'))
        for (const m of video) {
          const at = next.reduce((t, c) => (c.track === 'video' ? Math.max(t, end(c)) : t), 0);
          const clip = clipFromMedia(m, at, m.duration);
          added.push(clip);
          next = [...next, clip];
        }
      if (!locked('audio') && audio.length) {
        // A real song replaces the sample one.
        next = next.filter((c) => c.track !== 'audio' || c.audioUrl);
        for (const m of audio) {
          const clip = clipFromMedia(m, 0, m.duration);
          clip.start = nearestFree(next, clip);
          const room = totalDuration(next.filter((c) => c.track === 'video')) - clip.start;
          if (room > 1) clip.duration = Math.min(clip.duration, room);
          added.push(clip);
          next = [...next, clip];
        }
      }
      if (!added.length) return;
      edit(() => next);
      set({ playing: false, selectedId: null, playhead: added[0].start });
    },
    setCaptions: (captions) => {
      if (refused('text')) return;
      const next = [...get().clips.filter((c) => c.track !== 'text'), ...captions];
      // Auto already saved the pre-generation edit as its single undo step.
      if (get().generating) set({ clips: next });
      else edit(() => next);
      set({ selectedId: null, tracks: get().tracks.map((t) => t.id === 'text' ? { ...t, hidden: false } : t) });
    },
    placeCaptions: (y, id) => {
      if (refused('text')) return;
      edit(
        (clips) => clips.map((c) => (c.track === 'text' && (!id || c.id === id) ? { ...c, transform: { ...c.transform, y }, keyframes: c.keyframes.map((k) => ({ ...k, value: { ...k.value, y } })) } : c)),
        `gesture:captions-y:${id ?? 'all'}`,
      );
    },
    setStartFx: (id) => {
      set({ startFx: id, playhead: 0, playing: id !== null && totalDuration(get().clips) > 0 });
    },
    removeMedia: (id) => {
      const item = get().media.find((m) => m.id === id);
      if (!item) return;
      const from = (c: Clip) => (!!item.videoUrl && c.videoUrl === item.videoUrl) || (!!item.audioUrl && c.audioUrl === item.audioUrl) || (!!item.scene && c.scene === item.scene && c.track === 'video');
      // Captions come from what's said in the user's own files: with none of those left, they go too.
      const spoken = (c: Clip) => !from(c) && !!(c.videoUrl || c.audioUrl);
      const orphans = (c: Clip) => !!item.videoUrl && c.track === 'text' && !get().clips.some(spoken);
      const gone = get().clips.filter((c) => from(c) || orphans(c)).map((c) => c.id);
      const keep = (clips: Clip[]) => clips.filter((c) => !gone.includes(c.id));
      if (gone.length) edit((clips) => (get().magnetic ? packVideo(keep(clips)) : keep(clips)));
      set({
        media: get().media.filter((m) => m.id !== id),
        transcripts: Object.fromEntries(Object.entries(get().transcripts).filter(([k]) => k !== id)),
        excluded: get().excluded.filter((x) => x !== id),
        selectedId: gone.includes(get().selectedId ?? '') ? null : get().selectedId,
      });
    },
    transformCaptions: (p, tag) => {
      if (refused('text')) return;
      edit(
        (clips) => clips.map((c) => (c.track === 'text' ? { ...c, transform: { ...c.transform, ...p }, keyframes: c.keyframes.map((k) => ({ ...k, value: { ...k.value, ...p } })) } : c)),
        tag ?? `captions-transform:${Object.keys(p).join()}`,
      );
    },
    styleCaptions: (p) => {
      if (refused('text')) return;
      edit((clips) => clips.map((c) => {
        if (c.track !== 'text') return c;
        const styled = { ...c, ...p };
        if (!p.transform || !c.keyframes.length) return styled;
        const target = p.transform;
        // Keep each caption's animation relative to its new resting position.
        styled.keyframes = c.keyframes.map(({ t, value: v }) => ({
          t, value: {
            x: target.x + v.x - c.transform.x,
            y: target.y + v.y - c.transform.y,
            rotation: target.rotation + v.rotation - c.transform.rotation,
            scale: clamp(target.scale + v.scale - c.transform.scale, 0.1, 3),
            opacity: clamp(target.opacity + v.opacity - c.transform.opacity, 0, 1),
          },
        }));
        return styled;
      }), 'captions:style');
    },
    addReference: (ref) => set({ references: [ref, ...get().references] }),
    renameReference: (id, title) => set({ references: get().references.map((r) => (r.id === id ? { ...r, title } : r)) }),
    removeReference: (id) =>
      set({
        references: get().references.filter((r) => r.id !== id),
        activeRefId: get().activeRefId === id ? null : get().activeRefId,
      }),
    pinReference: (id) => set({ activeRefId: get().activeRefId === id ? null : id }),
    applyReference: (id) => {
      const ref = get().references.find((r) => r.id === id);
      if (!ref) return;
      edit((clips) => clips.map((c) => (c.track === 'text' && !locked('text') ? { ...c, captionStyle: ref.style.captionStyle } : c)));
      set({ activeRefId: id });
      get().notify(`Captions now match “${ref.title}”`);
    },
  };
});

export const useDuration = () => useEditor((s) => totalDuration(s.clips));
export const useSelectedClip = () => useEditor((s) => s.clips.find((c) => c.id === s.selectedId) ?? null);
