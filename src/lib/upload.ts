import type { MediaItem } from '../types';
import { uid } from './utils.ts';

/** Originals behind each blob URL, for the exporter and the transcriber to read. */
const files = new Map<string, File>();
export const fileFor = (url: string) => files.get(url);

/** Gives a stored file a blob URL again, after a reload. */
export function adoptFile(file: File) {
  const url = URL.createObjectURL(file);
  files.set(url, file);
  return url;
}

export const ACCEPT = 'video/*,audio/*,.mp4,.mov,.webm,.mkv,.mp3,.wav,.m4a';
export const isMedia = (f: File) => /^(video|audio)\//.test(f.type) || /\.(mp4|mov|webm|mkv|mp3|wav|m4a)$/i.test(f.name);
export const baseName = (file: File) => file.name.replace(/\.[^.]+$/, '');

/** Capture the first decoded frame without a second seek through a large file. */
function poster(video: HTMLVideoElement) {
  const scale = Math.min(320 / video.videoWidth, 160 / video.videoHeight);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.7);
}

function probe(file: File, kind: 'audio' | 'video'): Promise<{ url: string; duration: number; poster?: string }> {
  const url = adoptFile(file);
  const media = document.createElement(kind);
  media.preload = kind === 'audio' ? 'metadata' : 'auto';
  media.muted = true;
  if (media instanceof HTMLVideoElement) media.playsInline = true;

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => fail('Timed out reading'), 15000);
    const release = () => {
      clearTimeout(timeout);
      media.onloadeddata = media.onloadedmetadata = media.onerror = media.onseeked = null;
      media.removeAttribute('src');
      media.load();
    };
    const fail = (reason = 'This browser can’t play') => {
      release();
      URL.revokeObjectURL(url);
      files.delete(url);
      const format = kind === 'video' ? 'an MP4 (H.264)' : 'an MP3';
      reject(new Error(`${reason} ${file.name}. Try ${format} file.`));
    };
    const ready = () => {
      const { duration } = media;
      if (!Number.isFinite(duration) || duration <= 0) return fail('Couldn’t read the length of');
      let still: string | undefined;
      if (media instanceof HTMLVideoElement) {
        if (!media.videoWidth || !media.videoHeight) return fail();
        try {
          still = poster(media);
        } catch {
          // The poster is optional, including when canvas memory is limited.
        }
      }
      release();
      resolve({ url, duration, poster: still });
    };
    const inspect = () => {
      if (media.duration !== Infinity) return ready();
      // Browser recordings sometimes report Infinity until a seek to the end.
      media.onloadeddata = media.onloadedmetadata = null;
      media.onseeked = ready;
      try {
        media.currentTime = 1e7;
      } catch {
        fail();
      }
    };
    media.onerror = () => fail();
    if (kind === 'audio') media.onloadedmetadata = inspect;
    else media.onloadeddata = inspect;
    media.src = url;
  });
}

export async function readVideo(file: File) {
  const { url: videoUrl, duration, poster } = await probe(file, 'video');
  return { videoUrl, duration, poster };
}

async function readSound(file: File) {
  const { url: audioUrl, duration } = await probe(file, 'audio');
  return { audioUrl, duration };
}

export async function readMedia(file: File): Promise<MediaItem> {
  const sound = file.type.startsWith('audio/') || /\.(mp3|wav|m4a)$/i.test(file.name);
  const base = { id: uid('media'), name: baseName(file) };
  return sound ? { ...base, kind: 'audio', ...(await readSound(file)) } : { ...base, kind: 'video', ...(await readVideo(file)) };
}
