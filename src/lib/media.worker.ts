/// <reference lib="webworker" />
/**
 * Timeline analysis, off the main thread: loudness peaks for waveforms, and small stills for filmstrips.
 */
import { ALL_FORMATS, AudioSampleSink, BlobSource, CanvasSink, Input } from 'mediabunny';

declare const self: DedicatedWorkerGlobalScope;

export type MediaRequest =
  | { id: number; kind: 'peaks'; file: Blob; perSecond: number }
  | { id: number; kind: 'thumbs'; file: Blob; every: number; height: number };
export type MediaReply =
  | { id: number; peaks: Float32Array; perSecond: number }
  | { id: number; thumbs: ImageBitmap[]; every: number }
  | { id: number; error: string };

async function peaks(file: Blob, perSecond: number) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  if (!track || !(await track.canDecode())) return new Float32Array(0);
  const duration = await input.computeDuration();
  const out = new Float32Array(Math.ceil(duration * perSecond) + 1);
  let buf = new Float32Array(0);
  for await (const sample of new AudioSampleSink(track).samples()) {
    const n = sample.numberOfFrames;
    if (buf.length < n) buf = new Float32Array(n);
    const rate = sample.sampleRate;
    for (let ch = 0; ch < sample.numberOfChannels; ch++) {
      sample.copyTo(buf, { planeIndex: ch, format: 'f32-planar' });
      for (let i = 0; i < n; i++) {
        const bin = Math.floor((sample.timestamp + i / rate) * perSecond);
        const v = Math.abs(buf[i]);
        if (bin >= 0 && bin < out.length && v > out[bin]) out[bin] = v;
      }
    }
    sample.close();
  }
  // Scale to the loudest moment so quiet recordings still read.
  let max = 0;
  for (const v of out) max = Math.max(max, v);
  if (max > 0) for (let i = 0; i < out.length; i++) out[i] /= max;
  return out;
}

async function thumbs(file: Blob, every: number, height: number) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) return [];
  const first = await track.getFirstTimestamp();
  const duration = await input.computeDuration();
  const times: number[] = [];
  for (let t = 0; t < duration; t += every) times.push(Math.max(first, t));
  const sink = new CanvasSink(track, { height, poolSize: 2 });
  const out: ImageBitmap[] = [];
  for await (const wrapped of sink.canvasesAtTimestamps(times)) {
    if (!wrapped) {
      out.push(out[out.length - 1]);
      continue;
    }
    out.push(await createImageBitmap(wrapped.canvas));
  }
  return out.filter(Boolean);
}

self.onmessage = async ({ data }: MessageEvent<MediaRequest>) => {
  try {
    if (data.kind === 'peaks') {
      const p = await peaks(data.file, data.perSecond);
      self.postMessage({ id: data.id, peaks: p, perSecond: data.perSecond } satisfies MediaReply, [p.buffer]);
    } else {
      const t = await thumbs(data.file, data.every, data.height);
      self.postMessage({ id: data.id, thumbs: t, every: data.every } satisfies MediaReply, [...new Set(t)]);
    }
  } catch (e) {
    self.postMessage({ id: data.id, error: e instanceof Error ? e.message : String(e) } satisfies MediaReply);
  }
};
