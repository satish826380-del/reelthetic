/// <reference lib="webworker" />
/**
 * Makes the preview copy of an uploaded video: 540 px on the short side, H.264 at a low bitrate,
 * at most 30 fps, with a keyframe every second so seeking is instant. Runs off the main thread.
 */
import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } from 'mediabunny';

declare const self: DedicatedWorkerGlobalScope;

export interface ProxyRequest {
  id: number;
  file: Blob;
}
export type ProxyReply =
  | { id: number; progress: number }
  | { id: number; done: ArrayBuffer; width: number; height: number; hasAudio: boolean }
  | { id: number; error: string }
  /** The original is already light enough to preview as is (small H.264, at most 30 fps). */
  | { id: number; skip: true };

const SHORT = 540;
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

self.onmessage = async ({ data }: MessageEvent<ProxyRequest>) => {
  const { id, file } = data;
  try {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    // Re-encoding a whole video is the heaviest thing the editor does, and on a phone it makes
    // everything else stutter. A file that is already small H.264 (WhatsApp, screen recordings,
    // exports) plays smoothly as it is, so it's left alone.
    const track = await input.getPrimaryVideoTrack();
    if (track && (await track.getCodec()) === 'avc' && Math.min(track.displayWidth, track.displayHeight) <= 720) {
      const stats = await track.computePacketStats(60).catch(() => null);
      if ((stats?.averagePacketRate ?? 30) <= 31) return self.postMessage({ id, skip: true } satisfies ProxyReply);
    }
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    let size = { width: 0, height: 0 };
    const conversion = await Conversion.init({
      input,
      output,
      showWarnings: false,
      video: async (track) => {
        const w = track.displayWidth;
        const h = track.displayHeight;
        const k = Math.min(1, SHORT / Math.min(w, h));
        size = { width: even(w * k), height: even(h * k) };
        const stats = await track.computePacketStats(60).catch(() => null);
        const fps = stats?.averagePacketRate ?? 30;
        return {
          codec: 'avc',
          width: size.width,
          height: size.height,
          fit: 'fill',
          // Bake any phone rotation into the pixels, so every player shows it the same way up.
          allowTransformationMetadata: false,
          bitrate: 1_200_000,
          keyFrameInterval: 1,
          frameRate: fps > 31 ? 30 : undefined,
          forceTranscode: true,
        };
      },
      // Copied when the browser can play it as is, otherwise re-encoded small.
      audio: { bitrate: 96_000 },
    });
    if (!conversion.isValid) throw new Error(`Can't convert: ${conversion.discardedTracks.map((d) => d.reason).join(', ')}`);
    const hasAudio = conversion.utilizedTracks.some((t) => t.isAudioTrack());
    const hadAudio = (await input.getAudioTracks()).length > 0;
    // A proxy without the sound would play silent in the preview: better to keep using the original.
    if (hadAudio && !hasAudio) throw new Error('Could not keep the sound');
    let last = 0;
    conversion.onProgress = (p) => {
      if (p - last < 0.02 && p < 1) return;
      last = p;
      self.postMessage({ id, progress: p } satisfies ProxyReply);
    };
    await conversion.execute();
    const buffer = (output.target as BufferTarget).buffer!;
    self.postMessage({ id, done: buffer, ...size, hasAudio } satisfies ProxyReply, [buffer]);
  } catch (e) {
    self.postMessage({ id, error: e instanceof Error ? e.message : String(e) } satisfies ProxyReply);
  }
};
