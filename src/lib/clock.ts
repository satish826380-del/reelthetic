import { useEditor } from '../store/editor';

/**
 * The playback clock. While the reel plays it moves every display frame, but only the preview canvas
 * and a few imperative bits (playhead line, time readout) follow it frame by frame. The store's
 * `playhead`, which React components read, is updated at most ~10 times a second.
 *
 * Seeks made through the store (scrubbing, clicking a clip, undo) move the clock straight away.
 */

type Listener = (t: number) => void;

/** How often, at most, playback writes the playhead into the store. */
const PUBLISH_MS = 100;

let time = useEditor.getState().playhead;
/** The last value this clock wrote into the store, so its own writes aren't read as seeks. */
let published = time;
let lastPublish = 0;
const listeners = new Set<Listener>();

/** Seconds into the reel, exact to this frame. Prefer this to the store's `playhead` in per-frame code. */
export const clockTime = () => time;

/** Calls `fn` every time the clock moves: each frame while playing, and on every seek. */
export function onClock(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function emit() {
  for (const fn of listeners) fn(time);
}

function publish(now: number) {
  lastPublish = now;
  published = time;
  if (useEditor.getState().playhead !== time) useEditor.setState({ playhead: time });
}

/** Playback moves the clock to `t`. Listeners hear it now; the store at most every 100 ms. */
export function advanceClock(t: number, now = performance.now()) {
  time = t;
  emit();
  if (now - lastPublish >= PUBLISH_MS) publish(now);
}

/** Writes the exact time into the store now, e.g. when playback stops. */
export function flushClock() {
  publish(performance.now());
}

useEditor.subscribe((s, was) => {
  if (s.playhead !== was.playhead && s.playhead !== published) {
    // Somebody seeked: follow them.
    time = s.playhead;
    published = s.playhead;
    emit();
  } else if (was.playing && !s.playing && s.playhead === was.playhead && time !== s.playhead) {
    // Paused without a seek: the store gets the frame the picture stopped on, before anything reads it.
    publish(performance.now());
  }
});
