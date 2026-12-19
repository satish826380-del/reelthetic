import type { SceneId } from './lib/scenes';

export type TrackType = 'video' | 'text' | 'audio' | 'fx';
export type AspectRatio = '9:16' | '1:1' | '16:9';
export type CaptionStyle =
  | 'sandwich' | 'sandwich-ice' | 'sandwich-midnight' | 'hook' | 'punch' | 'oneword' | 'subtitle' | 'keyword' | 'pill' | 'name' | 'broll'
  | 'apple-clean' | 'shadow-pop' | 'shiny-sweep' | 'smooth-cross' | 'sliding-neon' | 'super-trendy' | 'smooth-fade' | 'smooth-slide' | 'hero-italic' | 'jatho-stack'
  | 'bounce-stack' | 'broken-glitch' | 'flicker-glow' | 'gradient-text' | 'metallic-serif' | 'pure-white' | 'karaoke-highlight' | 'gold-serif-keyword' | 'neon-money' | 'script-accent';
export type Transition = 'cut' | 'fade' | 'dip' | 'punch' | 'slide' | 'glitch';
export type SidebarTab = 'media' | 'reference' | 'text' | 'audio' | 'effects';
export type Mode = 'auto' | 'edit';
export type Tool = 'select' | 'razor';

export interface Track {
  id: TrackType;
  name: string;
  muted: boolean;
  locked: boolean;
  hidden: boolean;
}

/** x / y are percentages of the frame, scale and opacity are 0–1 based. */
export interface Transform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

/** `t` is seconds from the start of the clip. */
export interface Keyframe {
  t: number;
  value: Transform;
}

export interface Word {
  text: string;
  start: number;
  end: number;
}

export interface Clip {
  id: string;
  /** Tracks are one per type, so the type is also the track id. */
  track: TrackType;
  name: string;
  start: number;
  duration: number;
  /** Seconds into the source where the clip begins. */
  inPoint: number;
  /** Length of the source file. Undefined = can be extended freely. */
  sourceDuration?: number;
  /** Rendered picture only. Keep videoUrl for audio, transcription and switching styles. */
  motion?: { url: string; style: import('./lib/motionStyles').MotionStyle; moments: import('./lib/motionStyles').Moment[]; showCaptions?: boolean; aspect?: AspectRatio };
  scene?: SceneId;
  videoUrl?: string;
  poster?: string;
  audioUrl?: string;
  text?: string;
  /** When each word is said, in seconds from the start of the clip. */
  words?: Word[];
  /** Accent palette, for caption styles that offer more than one. */
  color?: string;
  /** Overrides the style's default placement relative to the speaker. */
  layer?: 'behind' | 'front';
  captionStyle?: CaptionStyle;
  transform: Transform;
  keyframes: Keyframe[];
  speed: number;
  volume: number;
  /** Set on clips loaded from a saved timeline: what the clip stands for there, so saving keeps every field. */
  tl?: { kind: 'shot' | 'element' | 'transition' | 'sfx'; data: Record<string, unknown> };
}

export interface MediaItem {
  id: string;
  kind: 'video' | 'audio' | 'fx';
  name: string;
  duration: number;
  scene?: SceneId;
  videoUrl?: string;
  audioUrl?: string;
  poster?: string;
}

export interface Reference {
  id: string;
  title: string;
  handle: string;
  duration: number;
  tags: string[];
  /** Cuts per 10 seconds. */
  pace: number;
  /** Five tonal values, dark to light, sampled from the reel. */
  mood: string[];
  /** Mock footage: the preview cuts between these at `pace`. */
  scenes: SceneId[];
  videoUrl?: string;
  url?: string;
  style: { captionStyle: CaptionStyle; transition: Transition };
}

export interface Message {
  id: string;
  from: 'you' | 'app';
  text: string;
}

/** One word of a transcript, in seconds. */
export interface TranscriptWord {
  word: string;
  start: number;
  end: number;
}

/** A sentence-sized stretch of a transcript, in seconds. */
export interface TranscriptSegment {
  text: string;
  start: number;
  end: number;
}

/**
 * What was said in a video, word by word. The server returns it for one source file; the app
 * also builds it for the whole reel (see lib/transcript.ts) for captions and edit planning.
 */
export interface Transcript {
  /** A follow-up request for missing speech failed. */
  incomplete?: boolean;
  text: string;
  words: TranscriptWord[];
  segments: TranscriptSegment[];
  /** As Groq reports it, e.g. "hindi" or "english". */
  language: string;
  /** Seconds. */
  duration: number;
}
