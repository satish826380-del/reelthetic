import { useEffect, useRef } from 'react';
import { captionState, drawCaption, hasDepth, loadCaptionFonts } from '../lib/captions';
import { clockTime, onClock } from '../lib/clock';
import { transformAt } from '../lib/clips';
import { MATTE_FPS, drawPerson, matteBroken, personMask } from '../lib/matte';
import { HOLD_FOR_PROXY, previewUrl, proxyPending } from '../lib/proxy';
import { drawScene } from '../lib/scenes';
import { drawShot } from '../lib/shotFrame';
import { NEEDS_PERSON, drawStartFx } from '../lib/startFx';
import { useEditor } from '../store/editor';
import type { Clip } from '../types';
import { onScreen } from './ReelScreen';
import { showsStartFx } from './StartFxLayer';

/**
 * The editor's preview, drawn on one canvas. The footage plays in <video> elements kept under the canvas
 * (the proxy copy when there is one), and each display frame the canvas is painted from them with
 * `drawShot`, the same drawing the exporter uses, then the captions on top.
 *
 * Nothing here goes through React per frame: the renderer follows the playback clock (lib/clock.ts)
 * and the store directly. Layers that didn't change are reused rather than drawn again:
 * - the shot, until the video presents a new frame (requestVideoFrameCallback) or its transform moves;
 * - the captions, once per output frame (30 fps), whatever the display's refresh rate;
 * - the whole picture while paused, until something on it changes.
 */
export function PreviewCanvas({ w, h, onPick }: { w: number; h: number; onPick?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const r = new Renderer(canvas.current!, holder.current!, w, h);
    return () => r.dispose();
  }, [w, h]);
  return (
    <div data-reel-screen className="absolute inset-0" onClick={onPick}>
      {/* The players stay in the page, under the canvas, so the browser keeps decoding them. */}
      <div ref={holder} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden bg-black" />
      <canvas ref={canvas} width={w * 2} height={h * 2} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
    </div>
  );
}

/**
 * Phones and tablets show the footage as the <video> itself, placed with CSS, and the canvas draws only
 * what goes on top. Copying every video frame into a canvas is cheap on a computer but slow on phones
 * (iPhones above all), and was what still made playback stutter there. The canvas path is kept for what
 * needs the pixels: words behind the person, opening effects and drawn scenes.
 */
const NATIVE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

const cssTransform = (t: { x: number; y: number; scale: number; rotation: number }) => `translate(${t.x}%, ${t.y}%) rotate(${t.rotation}deg) scale(${t.scale})`;

/** Whether players can say when they present a new frame. Without it, the shot is redrawn as time moves. */
const RVFC = typeof HTMLVideoElement !== 'undefined' && 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

/** Output frames per second the captions are drawn at. */
const CAPTION_FPS = 30;

interface Player {
  el: HTMLVideoElement;
  /** Bumped whenever the element presents a new frame, so the shot is only redrawn then. */
  frames: number;
  /** Last time this player was on screen or next up. */
  used: number;
}

type Layer = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
function layer(W: number, H: number): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  return { canvas, ctx: canvas.getContext('2d')! };
}

/** A version number per clip object: edits make new objects, so this changes exactly when a clip does. */
const versions = new WeakMap<Clip, number>();
let nextVersion = 0;
const versionOf = (c: Clip) => {
  let v = versions.get(c);
  if (v === undefined) versions.set(c, (v = ++nextVersion));
  return v;
};

class Renderer {
  private ctx: CanvasRenderingContext2D;
  private W: number;
  private H: number;
  private players = new Map<string, Player>();
  private shot: Layer;
  private scene: Layer;
  private captions: Layer;
  private behind: Layer;
  private front: Layer;
  private shotKey = '';
  private captionKey = '';
  private pictureKey = '';
  private hasShot = false;
  private mask: { source: string; canvas: HTMLCanvasElement } | null = null;
  private person: HTMLCanvasElement | null = null;
  private busy = false;
  private asked = '';
  private fonts = false;
  private raf = 0;
  private off: (() => void)[] = [];
  private dead = false;

  constructor(canvas: HTMLCanvasElement, private holder: HTMLElement, private w: number, private h: number) {
    this.ctx = canvas.getContext('2d')!;
    this.W = canvas.width;
    this.H = canvas.height;
    this.shot = layer(this.W, this.H);
    this.scene = layer(w, h);
    this.captions = layer(this.W, this.H);
    this.behind = layer(this.W, this.H);
    this.front = layer(this.W, this.H);
    // While playing, the picture only changes on a new output frame (30 fps) or a new video frame (which
    // invalidates by itself), so the clock only triggers a draw when the output frame number moves.
    this.off.push(
      onClock((t) => {
        const frame = Math.floor(t * CAPTION_FPS);
        if (frame === this.clockFrame && useEditor.getState().playing) return;
        this.clockFrame = frame;
        this.draw();
      }),
    );
    this.off.push(
      useEditor.subscribe((s, was) => {
        if (s.clips !== was.clips || s.tracks !== was.tracks || s.volume !== was.volume || s.playing !== was.playing || s.startFx !== was.startFx || s.proxies !== was.proxies || s.proxyProgress !== was.proxyProgress) this.invalidate();
      }),
    );
    void loadCaptionFonts().then(() => {
      this.fonts = true;
      this.invalidate();
    });
    this.draw();
  }

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.off.forEach((f) => f());
    for (const p of this.players.values()) this.release(p);
    this.players.clear();
  }

  /** Draw again on the next frame. */
  private invalidate = () => {
    if (this.dead || this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  };

  private player(url: string): Player {
    let p = this.players.get(url);
    if (p) return p;
    const el = document.createElement('video');
    el.playsInline = true;
    el.preload = 'auto';
    el.muted = true;
    el.className = 'absolute inset-0 size-full object-cover';
    el.src = url;
    const player: Player = { el, frames: 0, used: performance.now() };
    const fresh = () => {
      player.frames++;
      this.invalidate();
    };
    el.addEventListener('loadeddata', fresh);
    el.addEventListener('seeked', fresh);
    if (RVFC) {
      const each = () => {
        if (this.dead || !this.players.has(url)) return;
        fresh();
        el.requestVideoFrameCallback(each);
      };
      el.requestVideoFrameCallback(each);
    }
    this.holder.appendChild(el);
    this.players.set(url, player);
    return player;
  }

  /** Gives the decoder back: browsers only have a few. */
  private release(p: Player) {
    p.el.pause();
    p.el.removeAttribute('src');
    p.el.load();
    p.el.remove();
  }

  /** Plays, pauses and seeks the players to match the clock. Returns the one on screen. */
  private syncPlayers(video: Clip | undefined, upcoming: Clip | undefined, now: number, playing: boolean): Player | null {
    const s = useEditor.getState();
    // On phones a file still being optimised isn't loaded at all: the preview waits for its copy.
    const source = (c: Clip) => {
      const url = c.motion?.url ?? c.videoUrl;
      return HOLD_FOR_PROXY && proxyPending(url, s.proxyProgress) ? undefined : previewUrl(url, s.proxies);
    };
    const live = video && !video.scene ? source(video) : undefined;
    const nextUrl = upcoming && !upcoming.scene ? source(upcoming) : undefined;
    const stamp = performance.now();
    let shown: Player | null = null;

    if (live && video) {
      const p = this.player(live);
      p.used = stamp;
      shown = p;
      const v = p.el;
      const muted = s.tracks.find((t) => t.id === 'video')!.muted;
      const volume = muted ? 0 : s.volume * video.volume;
      const rate = Math.min(16, Math.max(0.0625, video.speed));
      if (v.playbackRate !== rate) v.playbackRate = rate;
      if (Math.abs(v.volume - volume) > 1e-3) v.volume = Math.min(1, volume);
      if (v.muted !== (volume === 0)) v.muted = volume === 0;
      const target = video.inPoint + (now - video.start) * video.speed;
      if (playing && v.paused) v.play().catch(() => {});
      if (!playing && !v.paused) v.pause();
      if ((!playing || !v.seeking) && Math.abs(v.currentTime - target) > (playing ? 0.12 : 0.015)) v.currentTime = target;
    }
    // The next file loads out of sight, parked on its first frame, so the cut to it doesn't flash.
    if (nextUrl && upcoming && nextUrl !== live) {
      const p = this.player(nextUrl);
      p.used = stamp;
      if (!p.el.paused) p.el.pause();
      p.el.muted = true;
      if (!p.el.seeking && Math.abs(p.el.currentTime - upcoming.inPoint) > 0.05) p.el.currentTime = upcoming.inPoint;
    }
    for (const [url, p] of this.players) {
      if (url === live || url === nextUrl) continue;
      if (!p.el.paused) p.el.pause();
      // Kept a moment, so scrubbing back and forth across a cut doesn't reload the file.
      if (stamp - p.used > 3000) {
        this.release(p);
        this.players.delete(url);
      }
    }
    return shown;
  }

  private draw() {
    if (this.dead) return;
    const s = useEditor.getState();
    const { W, H, w, h, ctx } = this;
    const playing = s.playing;
    const { now, video, captions, upcoming } = onScreen(s.clips, s.tracks, clockTime(), w, h);
    const player = this.syncPlayers(video, upcoming, now, playing);
    const local = video ? now - video.start : 0;

    // Whether the footage can show as the video element itself (phones), with only the overlays drawn here.
    const opening = !!video && showsStartFx(s.startFx, now, playing);
    const source = video ? video.videoUrl ?? video.scene ?? video.id : '';
    const depth = !!video?.videoUrl && !opening && !matteBroken() && captions.some(hasDepth);
    // Not waiting for readyState: while a player seeks, the element keeps showing its last frame by itself.
    const native = NATIVE && !!video && !video.scene && !opening && !depth && !!player;
    this.showNative(native ? player : null, native ? transformAt(video!, local) : null);
    if (native) return this.drawOverlays(captions, now);
    if (this.wasNative) {
      // Back to drawing the shot here: start from a clean slate.
      this.wasNative = false;
      this.shotKey = this.pictureKey = this.captionKey = this.nativeKey = '';
    }

    // 1. The shot, redrawn only when its picture or placement changes.
    let image: HTMLVideoElement | HTMLCanvasElement | null = null;
    let frameId = '';
    if (video?.scene) {
      const t = video.inPoint + local * video.speed;
      drawScene(this.scene.ctx, video.scene, t, w, h);
      image = this.scene.canvas;
      frameId = `scene:${video.scene}:${t.toFixed(3)}`;
    } else if (player && player.el.readyState >= 2 && player.el.videoWidth) {
      image = player.el;
      frameId = `${player.el.src}:${RVFC ? player.frames : player.el.currentTime.toFixed(3)}`;
    }
    if (video && image) {
      const t = transformAt(video, local);
      const key = `${video.id}:${versionOf(video)}:${frameId}:${t.x},${t.y},${t.scale},${t.rotation},${t.opacity}`;
      if (key !== this.shotKey) {
        drawShot(this.shot.ctx, image, video, local, W, H);
        this.shotKey = key;
        this.hasShot = true;
      }
    } else if (!video) {
      this.shot.ctx.fillStyle = '#000';
      this.shot.ctx.fillRect(0, 0, W, H);
      this.shotKey = 'black';
      this.hasShot = true;
    }
    // Not loaded yet (a seek, a new file): keep the last frame rather than flash black.

    // 2. The opening effect covers the shot while it runs (`opening`, above).
    // 3. Words behind the person, when there's a cutout of them.
    const mask = depth && this.mask?.source === source ? this.mask.canvas : null;

    // Captions are cached: redrawn only when one of them looks different (an animation step, a new word),
    // not on every output frame. A settled caption costs a single drawImage per frame.
    const captionKey = `${this.fonts}:${captions.map((c) => `${c.id}.${versionOf(c)}~${captionState(c, now - c.start, W, H, CAPTION_FPS)}`).join(',')}:${mask ? 'split' : 'all'}`;
    const pictureKey = `${this.shotKey}|${captionKey}|${opening ? `fx:${s.startFx}:${now.toFixed(3)}` : ''}|${mask ? 'm' : ''}`;
    if (pictureKey === this.pictureKey || !this.hasShot) return this.askForMask(video, local, playing, depth, source);
    this.pictureKey = pictureKey;

    let behind = 0;
    if (captionKey !== this.captionKey) {
      this.captionKey = captionKey;
      if (mask) {
        this.behind.ctx.clearRect(0, 0, W, H);
        this.front.ctx.clearRect(0, 0, W, H);
        for (const c of captions) behind += drawCaption(this.behind.ctx, c, now - c.start, W, H, 'behind');
        for (const c of captions) drawCaption(this.front.ctx, c, now - c.start, W, H, 'front');
        this.behindCount = behind;
      } else {
        this.captions.ctx.clearRect(0, 0, W, H);
        for (const c of captions) drawCaption(this.captions.ctx, c, now - c.start, W, H);
      }
    } else behind = this.behindCount;

    if (opening && s.startFx) {
      drawStartFx(ctx, s.startFx, this.shot.canvas, now, W, H, this.person);
      this.askForPerson(s.startFx);
    } else ctx.drawImage(this.shot.canvas, 0, 0);
    if (mask) {
      if (behind) {
        ctx.drawImage(this.behind.canvas, 0, 0);
        drawPerson(ctx, this.shot.canvas, mask, W, H);
      }
      ctx.drawImage(this.front.canvas, 0, 0);
    } else ctx.drawImage(this.captions.canvas, 0, 0);

    this.askForMask(video, local, playing, depth, source);
  }

  private behindCount = 0;
  private wasNative = false;
  private nativeKey = '';

  /** Shows `shown` as itself, placed like drawShot would, and hides the other players. Null: all hidden under the canvas. */
  private showNative(shown: Player | null, t: ReturnType<typeof transformAt> | null) {
    for (const p of this.players.values()) {
      const on = p === shown && t;
      const opacity = on ? String(t.opacity) : NATIVE ? '0' : '';
      const transform = on ? cssTransform(t) : '';
      if (p.el.style.opacity !== opacity) p.el.style.opacity = opacity;
      if (p.el.style.transform !== transform) p.el.style.transform = transform;
    }
  }

  /** Native mode: the canvas is see-through, with the captions only, redrawn when they change. */
  private drawOverlays(captions: Clip[], now: number) {
    const { W, H, ctx } = this;
    const key = `native:${this.fonts}:${captions.map((c) => `${c.id}.${versionOf(c)}~${captionState(c, now - c.start, W, H, CAPTION_FPS)}`).join(',')}`;
    this.wasNative = true;
    if (key === this.nativeKey) return;
    this.nativeKey = key;
    ctx.clearRect(0, 0, W, H);
    for (const c of captions) drawCaption(ctx, c, now - c.start, W, H);
  }
  private clockFrame = -1;

  /** Finds the person in the shot, one frame at a time, so the words behind them keep up. */
  private askForMask(video: Clip | undefined, local: number, playing: boolean, depth: boolean, source: string) {
    if (!video || !depth || this.busy || !this.hasShot) return;
    // Playing: about 15 cutouts a second (8 on phones). Paused: one for whatever frame is up.
    const key = playing ? `${video.id}:${Math.floor(local * MATTE_FPS)}` : `${video.id}:${this.shotKey}`;
    if (this.asked === key) return;
    this.busy = true;
    this.asked = key;
    void personMask(this.shot.canvas, this.W, this.H)
      .then((m) => {
        this.mask = m ? { source, canvas: m } : null;
        this.pictureKey = '';
        this.invalidate();
      })
      .finally(() => {
        this.busy = false;
      });
  }

  /** The Flash opening needs the speaker: found a frame behind, which doesn't show. */
  private askForPerson(id: NonNullable<ReturnType<typeof useEditor.getState>['startFx']>) {
    if (!NEEDS_PERSON.includes(id) || this.busy) return;
    this.busy = true;
    void personMask(this.shot.canvas, this.W, this.H)
      .then((m) => {
        if (m) this.person = m;
      })
      .finally(() => {
        this.busy = false;
      });
  }
}
