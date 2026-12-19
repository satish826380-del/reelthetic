import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Clip } from '../src/types.ts';
import { clipsBetween, cutTimeline, end, identity, splitVideo, totalDuration } from '../src/lib/clips.ts';

const video: Clip = {
  id: 'v', name: 'video', track: 'video', start: 0, duration: 6, speed: 2, inPoint: 10,
  volume: 1, transform: identity, keyframes: [],
};
const caption: Clip = {
  ...video, id: 'c', track: 'text', speed: 1, inPoint: 0, captionStyle: 'subtitle',
  text: 'one two three', words: ['one', 'two', 'three'].map((text, i) => ({ text, start: 2 * i, end: 2 * i + 1 })),
};
const timeline = [video, caption];

test('windowed playback preserves stack order, overlaps and exact boundaries across a cut', () => {
  const long = Array.from({ length: 300 }, (_, i) => ({ ...video, id: String(i), start: i, duration: i % 19 ? 1 : 8 })).reverse();
  for (const clips of [long, cutTimeline(long, 33.5, 43.25, true), long]) {
    for (const t of [0, 1, 33.5, 44, 89.3, 127, 299, 300]) {
      assert.deepEqual(clipsBetween(clips, t, t + 2), clips.filter((c) => c.start <= t + 2 && end(c) > t));
    }
    assert.equal(totalDuration(clips), Math.max(...clips.map(end)));
  }
});

test('cutting across shots removes the spoken interval and preserves source time', () => {
  const shots = splitVideo(timeline, 'v', 3, 'second', false);
  const result = cutTimeline(shots, 2, 4, true);
  assert.deepEqual(result.filter((c) => c.track === 'video').map((c) => [c.start, c.duration, c.inPoint]), [[0, 2, 10], [2, 2, 18]]);
  assert.deepEqual(result.filter((c) => c.track === 'text').map((c) => [c.start, c.text, c.words![0].start]), [[0, 'one', 0], [2, 'three', 0]]);
  assert.equal(totalDuration(result), 4);
  assert.equal(caption.text, 'one two three');
});

test('two video splits followed by deletion remove only the matching caption', () => {
  const first = splitVideo(timeline, 'v', 2, 'middle', true);
  const second = splitVideo(first, 'middle', 4, 'right', true);
  const result = cutTimeline(second, 2, 4, true);
  assert.deepEqual(result.filter((c) => c.track === 'text').map((c) => [c.start, c.text]), [[0, 'one'], [2, 'three']]);
  assert.equal(new Set(result.map((c) => c.id)).size, result.length);
});

test('left and right trims keep local word times and never duplicate a crossing word', () => {
  const left = cutTimeline(timeline, 0, 2.25, true);
  assert.equal(left[0].inPoint, 14.5);
  assert.equal(left[1].text, 'two three');
  assert.deepEqual(left[1].words![0], { text: 'two', start: 0, end: 0.75 });
  const right = cutTimeline(timeline, 2.75, 6, true);
  assert.equal(right[1].text, 'one two');
  assert.equal(right[1].words![1].end, 2.75);
  const split = splitVideo(timeline, 'v', 2.5, 'right', true);
  assert.equal(split.filter((c) => c.track === 'text').map((c) => c.text).join(' '), caption.text);
});

test('nonmagnetic cuts leave a gap and locked tracks remain intact', () => {
  const gap = cutTimeline(timeline, 2, 4, false);
  assert.equal(gap.at(-1)?.start, 4);
  assert.equal(totalDuration(gap), 6);
  assert.equal(cutTimeline(timeline, 0, 6, true, ['text'])[0], caption);
  assert.deepEqual(cutTimeline(timeline, 0, 6, true), []);
});

test('a split in silence does not leave a duplicate caption', () => {
  const split = splitVideo(timeline, 'v', 5.5, 'tail', true);
  assert.equal(split.filter((c) => c.track === 'text').length, 1);
  assert.equal(split.find((c) => c.track === 'text')?.text, caption.text);
});
