/**
 * Takes the sound out of a video in the browser, as small mono audio, so only that is uploaded for
 * transcription: no ffmpeg is needed on the server, and every request stays under the 4.5 MB a
 * Vercel function accepts. Opus in Ogg where the browser can encode it (about 3 kB a second), else
 * 16 kHz WAV (32 kB a second). Long audio comes back in overlapping parts.
 */
import { ALL_FORMATS, BlobSource, BufferTarget, canEncodeAudio, Conversion, Input, OggOutputFormat, Output, WavOutputFormat } from 'mediabunny';

/** Bytes a part may take, under Vercel's 4.5 MB request limit with room to spare. */
const MAX_BYTES = 3.5 * 1024 * 1024;
/** Seconds two parts share, so no word is cut in half. */
export const OVERLAP = 1.5;

export interface AudioPart {
  audio: Blob;
  /** Where the part starts in the file, in seconds. */
  start: number;
  end: number;
}

export class NoSound extends Error {}

async function convert(file: Blob, opus: boolean, trim: { start: number; end: number } | undefined, signal: AbortSignal, onProgress: (p: number) => void) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ format: opus ? new OggOutputFormat() : new WavOutputFormat(), target });
  const conversion = await Conversion.init({
    input,
    output,
    showWarnings: false,
    video: { discard: true },
    audio: opus
      ? { codec: 'opus', numberOfChannels: 1, sampleRate: 48000, bitrate: 24000, forceTranscode: true }
      : { codec: 'pcm-s16', numberOfChannels: 1, sampleRate: 16000, forceTranscode: true },
    trim,
  });
  if (!conversion.isValid || !conversion.utilizedTracks.some((t) => t.type === 'audio')) throw new NoSound('This file has no sound to transcribe.');
  const stop = () => void conversion.cancel();
  signal.addEventListener('abort', stop, { once: true });
  conversion.onProgress = onProgress;
  try {
    await conversion.execute();
  } finally {
    signal.removeEventListener('abort', stop);
  }
  signal.throwIfAborted();
  return new Blob([target.buffer!], { type: opus ? 'audio/ogg' : 'audio/wav' });
}

/** The sound of `file`, in parts small enough to send. */
export async function speechAudio(file: Blob, signal: AbortSignal, onProgress: (p: number) => void): Promise<AudioPart[]> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new NoSound('This file has no sound to transcribe.');
  const duration = await input.computeDuration();
  const opus = await canEncodeAudio('opus', { numberOfChannels: 1, sampleRate: 48000, bitrate: 24000 }).catch(() => false);
  const perSecond = opus ? 3200 : 32000;
  const length = Math.max(30, Math.floor(MAX_BYTES / perSecond) - 5);
  if (duration <= length) return [{ audio: await convert(file, opus, undefined, signal, onProgress), start: 0, end: duration }];
  const parts: AudioPart[] = [];
  const count = Math.ceil(duration / length);
  for (let i = 0; i < count; i++) {
    const start = Math.max(0, i * length - OVERLAP);
    const end = Math.min(duration, (i + 1) * length);
    parts.push({ audio: await convert(file, opus, { start, end }, signal, (p) => onProgress((i + p) / count)), start, end });
  }
  return parts;
}
