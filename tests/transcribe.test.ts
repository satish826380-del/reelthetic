/**
 * npm test
 *
 * Most of these need nothing. The last one calls Groq for real with tests/fixtures/sample.mp3
 * (about 8 s of synthesised English speech); it needs ffmpeg and GROQ_API_KEY in .env, and is
 * skipped without a key.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Transcript } from '../src/types.ts';
import { chunkPlan, findHoles, fromGroq, mergeChunks, transcribeVideo } from '../server/transcribe.ts';

const sample = join(import.meta.dirname, 'fixtures', 'sample.mp3');
const env = join(import.meta.dirname, '..', '.env');
const key = process.env.GROQ_API_KEY ?? (existsSync(env) ? readFileSync(env, 'utf8').match(/^GROQ_API_KEY=(.+)$/m)?.[1]?.trim() : undefined);

test('long audio is planned as overlapping 10 minute pieces', () => {
  const parts = chunkPlan(1500);
  assert.deepEqual(
    parts.map((p) => [p.start, p.end]),
    [[0, 600], [598.5, 1200], [1198.5, 1500]],
  );
  // Every moment belongs to exactly one piece.
  assert.equal(parts[0].to, parts[1].from);
  assert.equal(parts[1].to, parts[2].from);
});

test('pieces are merged with their times shifted and the overlap heard once', () => {
  const piece = (words: [string, number][]): Transcript => ({
    text: '',
    words: words.map(([word, start]) => ({ word, start, end: start + 0.3 })),
    segments: [],
    language: 'english',
    duration: 600,
  });
  const parts = chunkPlan(900);
  const repeated = mergeChunks([{ offset: 0, result: piece([['very', 0], ['very', 0.25]]) }], parts);
  assert.equal(repeated.text, 'very very');
  const merged = mergeChunks(
    [
      // The first piece hears "end" in the overlap; so does the second, at its own time 0.9.
      { offset: parts[0].start, result: piece([['start', 1], ['before', 598], ['end', 599.4]]) },
      { offset: parts[1].start, result: piece([['end', 0.9], ['after', 2]]) },
    ],
    parts,
  );
  assert.deepEqual(
    merged.words.map((w) => [w.word, Math.round(w.start * 10) / 10]),
    [['start', 1], ['before', 598], ['end', 599.4], ['after', 600.5]],
  );
});

test('speech Whisper skipped is found, but silence and pauses are not', () => {
  const word = (start: number, end = start + 0.3) => ({ start, end });
  // Words to 10 s, one word stretched from 10 s to 30 s, words again from 30 s to 41.8 s, then nothing.
  const words = [...Array.from({ length: 20 }, (_, i) => word(i * 0.5)), word(10, 30), ...Array.from({ length: 24 }, (_, i) => word(30 + i * 0.5))];
  const silences = [{ start: 47, end: 53.3 }];
  const holes = findHoles(words, 53.3, silences);
  // 11.2 to 30 is cut into two pieces; 41.8 to 47 is heard; the silence at the end is left out.
  assert.deepEqual(
    holes.map((h) => [Math.round(h.start * 10) / 10, Math.round(h.end * 10) / 10]),
    [[11.2, 20.6], [20.6, 30], [41.8, 47]],
  );
  // Short pauses between words are no hole.
  assert.deepEqual(findHoles([word(0), word(1.2), word(2.4)], 2.8, []), []);
});

test('a segment without word timestamps is recovered without repeating timed speech', () => {
  const t = fromGroq({
    words: [{ word: 'Hi', start: 0.1, end: 0.4 }, { word: 'bad', start: 3, end: 2 }],
    segments: [{ text: 'Hi', start: 0, end: 1 }, { text: 'नमस्ते दोस्तों', start: 2, end: 3 }],
  });
  assert.deepEqual(t.words.map((w) => [w.word, w.start]), [['Hi', 0.1], ['नमस्ते', 2], ['दोस्तों', 2.5]]);
});

test('transcribes a sample file with Groq, word by word', { skip: !key && 'GROQ_API_KEY not set', timeout: 60_000 }, async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'reelthetic-test-cache-'));
  const stages: string[] = [];
  try {
    const t = await transcribeVideo(sample, { apiKey: key, language: 'en', cacheDir, onStage: (s) => stages.push(s) });
    assert.match(t.text.toLowerCase(), /transcription/);
    assert.ok(t.words.length >= 10, `expected words, got ${t.words.length}`);
    for (const [i, w] of t.words.entries()) {
      assert.ok(w.end >= w.start, `"${w.word}" ends before it starts`);
      if (i) assert.ok(w.start >= t.words[i - 1].start, 'words are in order');
    }
    assert.ok(t.duration > 5 && t.duration < 15);
    assert.deepEqual(stages, ['extracting', 'transcribing']);

    // The same audio again comes from the cache, without calling Groq.
    const again: string[] = [];
    const cached = await transcribeVideo(sample, { apiKey: 'not-a-real-key', language: 'en', cacheDir, onStage: (s) => again.push(s) });
    assert.deepEqual(cached, t);
    assert.deepEqual(again, ['extracting']);
    console.log(`  ${t.words.length} words: ${t.words.map((w) => `${w.word}@${w.start.toFixed(2)}`).join(' ')}`);
  } finally {
    await rm(cacheDir, { recursive: true, force: true });
  }
});
