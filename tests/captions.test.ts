import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromGroq } from '../server/transcribe.ts';
import { reelTranscript, wordsToCues } from '../src/lib/captionTiming.ts';
import { identity } from '../src/lib/clips.ts';
import type { Clip, MediaItem } from '../src/types.ts';

const video: Clip = {
  track: 'video', videoUrl: 'blob:test', name: 'take', id: 'a', start: 0, inPoint: 0, duration: 1,
  transform: identity, speed: 1, volume: 1, keyframes: [],
};
const media: MediaItem[] = [{ kind: 'video', id: 'v', videoUrl: video.videoUrl, name: 'take', duration: 4 }];
const speech = fromGroq({ words: [
  { word: 'one', start: 0.1, end: 0.6 },
  { word: 'two', start: 0.85, end: 1.35 },
  { word: 'three', start: 1.4, end: 1.9 },
] });

test('adjacent shots keep a crossing word intact and include it once', () => {
  const second = { ...video, id: 'b', inPoint: 1, start: 1 };
  const transcript = reelTranscript([second, video], media, { v: speech });
  assert.deepEqual(transcript.words, speech.words);
  assert.equal(video.duration, 1);
});

test('trimming and speed changes keep audible words in reel time', () => {
  const clip = { ...video, start: 2, inPoint: 1, speed: 2, duration: 0.4 };
  const result = reelTranscript([clip], media, { v: speech });
  assert.equal(result.text, 'two three');
  assert.equal(result.words[0].start, 2);
  assert.equal(result.words[1].end, 2.4);
});

test('voiceover is used when the video has no speech', () => {
  const audio: Clip = { ...video, videoUrl: undefined, audioUrl: 'blob:voice', track: 'audio', duration: 2 };
  const voice: MediaItem = { kind: 'audio', id: 'm', name: 'voice', audioUrl: audio.audioUrl, duration: 2 };
  assert.equal(reelTranscript([video, audio], [...media, voice], { m: speech }).text, 'one two three');
});

test('short phrases across silence stay separate with local word timing', () => {
  const cues = wordsToCues([{ text: 'Hello', start: 0, end: 0.5 }, { text: 'again', start: 5, end: 5.3 }], 5.35);
  assert.deepEqual(cues.map((q) => [q.text, q.start, q.end]), [['Hello', 0, 0.75], ['again', 5, 5.35]]);
  assert.equal(cues[1].words[0].start, 0);
});

test('a short sentence ends at punctuation even without a pause', () => {
  const cues = wordsToCues([{ text: 'Hi there. How are you?', start: 0, end: 2 }], 2);
  assert.deepEqual(cues.map((q) => q.text), ['Hi there.', 'How are you?']);
  assert.equal(cues[0].end, cues[1].start);
});

test('fast speech, malformed timestamps and the final frame cannot cause overlapping cues', () => {
  const cues = wordsToCues([
    { text: 'bad', start: NaN, end: 1 },
    { text: 'one two three four five six', start: -0.1, end: 0.16 },
    { text: 'seven', start: 0.16, end: 0.5 },
    { text: 'outside', start: 0.4, end: 0.6 },
  ], 0.21);
  assert.equal(cues[0].words.length, 6);
  assert.equal(cues[0].end, cues[1].start);
  assert.equal(cues[1].end, 0.21);
  assert.equal(cues.length, 2);
});

test('a segment without word timestamps is recovered without repeating timed speech', () => {
  const t = fromGroq({
    words: [{ word: 'Hi', start: 0.1, end: 0.4 }, { word: 'bad', start: 3, end: 2 }],
    segments: [{ text: 'Hi', start: 0, end: 1 }, { text: 'नमस्ते दोस्तों', start: 2, end: 3 }],
  });
  assert.deepEqual(t.words.map((w) => [w.word, w.start]), [['Hi', 0.1], ['नमस्ते', 2], ['दोस्तों', 2.5]]);
});
