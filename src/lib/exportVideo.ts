import {
  ALL_FORMATS, AudioBufferSource, BlobSource, BufferTarget, CanvasSource, Input, Mp4OutputFormat, Output, VideoSampleSink,
  getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, type VideoSample,
} from 'mediabunny';
import { useJobs } from '../store/jobs';
import type { AspectRatio, Clip, Track } from '../types';
import { mixdown } from './audio';
import { captionsForFrame, loadCaptionFonts, drawCaption, hasDepth, place } from './captions';
import { end, totalDuration, transformAt } from './clips';
import { drawPerson, personMask } from './matte';
import { drawScene } from './scenes';
import { NEEDS_PERSON, drawStartFx, fxLength, type StartFxId } from './startFx';
import { fileFor } from './upload';

interface Project {
  clips: Clip[];
  tracks: Track[];
  aspect: AspectRatio;
  /** Length of the short side in pixels. */
  quality: number;
  fps: number;
  /** Put hero words behind the person in the shot. */
  depth?: boolean;
  /** The effect the reel opens with. */
  startFx?: StartFxId | null;
}

type Ctx = CanvasRenderingContext2D;

/** Frame size in the preview. */
const FRAME: Record<AspectRatio, [number, number]> = { '9:16': [360, 640], '1:1': [480, 480], '16:9': [640, 360] };

function cover(iw: number, ih: number, w: number, h: number): [number, number, number, number] {
  const k = Math.max(w / iw, h / ih);
  return [(w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k];
}

/** Frames of one uploaded clip, in order. Falls back to a <video> when the file can't be decoded directly. */
class ClipFrames {
  private frames?: AsyncGenerator<VideoSample | null, void, unknown>;
  private sample: VideoSample | null = null;
  private video?: HTMLVideoElement;

  static async open(clip: Clip, times: number[]) {
    const self = new ClipFrames();
    const url = clip.motion?.url ?? clip.videoUrl!;
    const file = fileFor(url);
    try {
      const track = file && (await new Input({ source: new BlobSource(file), formats: ALL_FORMATS }).getPrimaryVideoTrack());
      if (track && (await track.canDecode())) {
        // Some files start a little after zero; asking for anything earlier returns nothing.
        const first = await track.getFirstTimestamp();
        self.frames = new VideoSampleSink(track).samplesAtTimestamps(times.map((t) => Math.max(t, first)));
        return self;
      }
    } catch {
      // Use the fallback below.
    }
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    await new Promise<void>((resolve, reject) => {
      v.onloadeddata = () => resolve();
      v.onerror = () => reject(new Error(`Couldn’t read “${clip.name}”.`));
    });
    self.video = v;
    return self;
  }

  async next(time: number) {
    if (this.frames) {
      const { value } = await this.frames.next();
      if (value) {
        this.sample?.close();
        this.sample = value;
      }
      return;
    }
    const v = this.video!;
    const t = Math.min(time, Math.max(0, v.duration - 0.05));
    if (Math.abs(v.currentTime - t) < 1e-3) return;
    await new Promise<void>((resolve) => {
      v.onseeked = () => resolve();
      v.currentTime = t;
    });
  }

  draw(c: Ctx, w: number, h: number) {
    if (this.sample) this.sample.draw(c, ...cover(this.sample.displayWidth, this.sample.displayHeight, w, h));
    else if (this.video) c.drawImage(this.video, ...cover(this.video.videoWidth, this.video.videoHeight, w, h));
  }

  close() {
    this.sample?.close();
    this.sample = null;
    void this.frames?.return();
    this.video?.removeAttribute('src');
  }
}

async function render({ clips, tracks, aspect, quality, fps, depth = false, startFx = null }: Project, signal: AbortSignal, onProgress: (progress: number, stage: string) => void): Promise<Blob> {
  if (!('VideoEncoder' in window)) throw new Error('This browser can’t make videos. Use an up-to-date Chrome, Edge or Safari.');
  const total = totalDuration(clips);
  if (total < 0.05) throw new Error('There’s nothing on the timeline to export.');

  const [fw, fh] = FRAME[aspect];
  const even = (n: number) => Math.round(n / 2) * 2;
  const W = even((quality * fw) / Math.min(fw, fh));
  const H = even((quality * fh) / Math.min(fw, fh));
  const bitrate = Math.round(W * H * fps * (fps > 30 ? 0.1 : 0.13));
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H });
  if (!codec) throw new Error('This device can’t make a video that large. Try a lower resolution.');

  onProgress(0, 'Mixing the sound');
  await loadCaptionFonts();
  const sound = await mixdown(clips, tracks, total, undefined, undefined, startFx);
  signal.throwIfAborted();

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d', { alpha: false })!;
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const picture = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(picture, { frameRate: fps });
  const audioCodec = sound && (await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: sound.sampleRate }));
  if (sound && !audioCodec) throw new Error('This browser can’t encode sound. Use an up-to-date Chrome, Edge or Safari.');
  const audio = audioCodec ? new AudioBufferSource({ codec: audioCodec, bitrate: 192000 }) : null;
  if (audio) output.addAudioTrack(audio);

  const hidden = (id: string) => !!tracks.find((t) => t.id === id)?.hidden;
  const shots = hidden('video') ? [] : clips.filter((k) => k.track === 'video');
  const texts = hidden('text') ? [] : clips.filter((k) => k.track === 'text');
  const frames = Math.max(1, Math.round(total * fps));
  const shotAt = (t: number) => shots.find((k) => t >= k.start - 1e-6 && t < end(k) - 1e-6);
  const open = new Map<string, ClipFrames>();
  let still: HTMLCanvasElement | null = null;
  let shotFrame: HTMLCanvasElement | null = null;
  const opening = startFx ? fxLength(startFx) : 0;

  const layer = (clip: Clip, local: number) => {
    const t = transformAt(clip, local);
    c.save();
    place(c, t, W, H);
    c.globalAlpha *= t.opacity;
    c.translate(-W / 2, -H / 2);
    c.beginPath();
    c.rect(0, 0, W, H);
    c.clip();
    if (clip.scene) drawScene(c, clip.scene, clip.inPoint + local * clip.speed, W, H);
    else open.get(clip.id)?.draw(c, W, H);
    c.restore();
  };

  try {
    await output.start();
    if (audio) {
      await audio.add(sound!);
      audio.close();
    }
    let breath = performance.now();
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted();
      const t = i / fps;
      const shot = shotAt(t);
      const local = shot ? Math.max(0, t - shot.start) : 0;
      const fx = !!startFx && !!shot && t < opening;

      // Finished clips give their memory back.
      for (const [id, f] of open)
        if (id !== shot?.id) {
          f.close();
          open.delete(id);
        }
      if (shot?.videoUrl) {
        let f = open.get(shot.id);
        if (!f) {
          const times: number[] = [];
          for (let k = i; k < frames && shotAt(k / fps) === shot; k++) times.push(shot.inPoint + Math.max(0, k / fps - shot.start) * shot.speed);
          f = await ClipFrames.open(shot, times);
          open.set(shot.id, f);
        }
        await f.next(shot.inPoint + local * shot.speed);
      }

      c.fillStyle = '#000';
      c.fillRect(0, 0, W, H);
      if (shot) layer(shot, local);
      // The opening effect, drawn from the shot as it would look.
      if (fx) {
        shotFrame ??= document.createElement('canvas');
        if (shotFrame.width !== W || shotFrame.height !== H) {
          shotFrame.width = W;
          shotFrame.height = H;
        }
        shotFrame.getContext('2d')!.drawImage(canvas, 0, 0);
        const person = NEEDS_PERSON.includes(startFx!) ? await personMask(shotFrame, W, H) : null;
        drawStartFx(c, startFx!, shotFrame, t, W, H, person);
      }
      const showing = captionsForFrame(shot, t, texts.filter((k) => t >= k.start && t < end(k)), W, H);
      // While the opening effect runs the picture is its own, with no speaker to go behind.
      const mask = depth && shot?.videoUrl && !fx && showing.some(hasDepth) ? await personMask(canvas, W, H) : null;
      if (mask) {
        still ??= document.createElement('canvas');
        if (still.width !== W || still.height !== H) {
          still.width = W;
          still.height = H;
        }
        still.getContext('2d')!.drawImage(canvas, 0, 0);
        for (const k of showing) drawCaption(c, k, t - k.start, W, H, 'behind');
        drawPerson(c, still, mask, W, H);
        for (const k of showing) drawCaption(c, k, t - k.start, W, H, 'front');
      } else for (const k of showing) drawCaption(c, k, t - k.start, W, H);

      await picture.add(t, 1 / fps);
      onProgress((i + 1) / frames, 'Rendering');
      // Let the page breathe, so Cancel works and nothing freezes.
      if (performance.now() - breath > 30) {
        await new Promise((r) => setTimeout(r));
        breath = performance.now();
      }
    }
    picture.close();
    onProgress(1, 'Finishing');
    await output.finalize();
  } catch (e) {
    if (output.state !== 'canceled' && output.state !== 'finalized') await output.cancel();
    throw e;
  } finally {
    open.forEach((f) => f.close());
  }
  return new Blob([target.buffer!], { type: 'video/mp4' });
}

let job: AbortController | null = null;

/** Renders the reel and saves it. Progress lives in the jobs store. */
export async function startExport(project: Project, name: string) {
  const was = useJobs.getState().exporting;
  if (was.state === 'running') return;
  if (was.state === 'done') URL.revokeObjectURL(was.url);
  job = new AbortController();
  const { signal } = job;
  let shown = '';
  const onProgress = (progress: number, stage: string) => {
    const key = `${stage}${Math.floor(progress * 100)}`;
    if (key === shown) return;
    shown = key;
    useJobs.setState({ exporting: { state: 'running', progress, stage } });
  };
  onProgress(0, 'Getting ready');
  try {
    const blob = await render(project, signal, onProgress);
    const file = `${name.trim().replace(/[\\/:*?"<>|\s]+/g, '-').toLowerCase() || 'reel'}.mp4`;
    const url = URL.createObjectURL(blob);
    useJobs.setState({ exporting: { state: 'done', url, name: file, size: blob.size } });
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    a.click();
  } catch (e) {
    useJobs.setState({ exporting: signal.aborted ? { state: 'idle' } : { state: 'failed', message: e instanceof Error ? e.message : String(e) } });
  }
}

export const cancelExport = () => job?.abort();
