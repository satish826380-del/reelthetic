export type CaptionStyle =
  | 'sandwich' | 'sandwich-ice' | 'sandwich-midnight' | 'hook' | 'punch' | 'oneword' | 'subtitle' | 'keyword' | 'pill' | 'name' | 'broll'
  | 'apple-clean' | 'shadow-pop' | 'shiny-sweep' | 'smooth-cross' | 'sliding-neon' | 'super-trendy' | 'smooth-fade' | 'smooth-slide' | 'hero-italic' | 'jatho-stack'
  | 'bounce-stack' | 'broken-glitch' | 'flicker-glow' | 'gradient-text' | 'metallic-serif' | 'pure-white' | 'karaoke-highlight' | 'gold-serif-keyword' | 'neon-money' | 'script-accent';

export interface Word {
  text: string;
  start: number;
  end: number;
}

/** One caption to draw. Times are in seconds from its start. */
export interface Caption {
  text: string;
  words?: Word[];
  duration: number;
  captionStyle: CaptionStyle;
  /** Accent palette, for looks that offer more than one. */
  color?: string;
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
 * What was said in a video, word by word.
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
