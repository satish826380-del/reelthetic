import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pausesOf } from '../server/audioTranscripts.ts';

test('pausesOf finds gaps of 0.35 s or more, including the start and end', () => {
  const words = [
    { start: 0.5, end: 0.9 },
    { start: 1.0, end: 1.4 }, // 0.1 s gap: not a pause
    { start: 2.0, end: 2.3 }, // 0.6 s gap: a pause
  ];
  assert.deepEqual(pausesOf(words, 3), [
    { start: 0, end: 0.5, duration: 0.5 },
    { start: 1.4, end: 2, duration: 0.6 },
    { start: 2.3, end: 3, duration: 0.7 },
  ]);
});

test('pausesOf handles no words', () => {
  assert.deepEqual(pausesOf([], 10), []);
});
