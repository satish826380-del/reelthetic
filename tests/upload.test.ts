import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileFor, readMedia, readVideo } from '../src/lib/upload.ts';

class TestVideo {
  src = '';
  duration = 8;
  currentTime = 0;
  videoWidth = 720;
  videoHeight = 1280;
  onloadeddata: (() => void) | null = null;
  onseeked: (() => void) | null = null;
  released = false;
  removeAttribute() { this.src = ''; }
  load() { this.released = true; }
}

const file = new File(['sample'], 'test.mp4', { type: 'video/mp4' });
let video: TestVideo;
// A fresh document and decoder per test, isolated in this test process.
test.beforeEach(() => {
  video = new TestVideo();
  Object.assign(globalThis, {
    HTMLVideoElement: TestVideo,
    document: { createElement: (tag: string) => tag === 'canvas' ? { getContext: () => null } : video },
  });
});

test('a normal video imports without waiting for a seek or a canvas', async () => {
  const pending = readMedia(file);
  video.onloadeddata!();
  const result = await pending;
  assert.equal(result.duration, 8);
  assert.equal(video.currentTime, 0);
  assert.equal(video.released, true);
  assert.equal(fileFor(result.videoUrl!), file);
});

test('a recording can acquire a finite duration on seek', async () => {
  video.duration = Infinity;
  const pending = readVideo(file);
  video.onloadeddata!();
  video.duration = 17;
  video.onseeked!();
  assert.equal((await pending).duration, 17);
});

test('an unknown duration cannot reach the timeline', async () => {
  video.duration = Infinity;
  const pending = readVideo(file);
  const url = video.src;
  video.onloadeddata!();
  video.onseeked!();
  await assert.rejects(pending, /length/);
  assert.equal(fileFor(url), undefined);
  assert.equal(video.released, true);
});

test('a stalled decoder releases its file and callbacks', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pending = readVideo(file);
  const url = video.src;
  t.mock.timers.tick(15000);
  await assert.rejects(pending, /Timed out/);
  assert.equal(fileFor(url), undefined);
  assert.equal(video.onloadeddata, null);
  assert.equal(video.released, true);
});
