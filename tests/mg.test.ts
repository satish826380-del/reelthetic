/**
 * Motion graphics pipeline tests. Need ffmpeg; no network (Groq and Deepgram are faked).
 *
 * The key guarantee: whatever goes to a transcription service is the extracted audio.ogg,
 * never the video.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { transcribeVideoAudio } from '../server/mg/audio.ts';
import { captionsPlan, makeEditPlan } from '../server/mg/editPlan.ts';
import { probe } from '../server/mg/proc.ts';
import { validatePlan } from '../server/mg/registry.ts';
import { effectRanges } from '../server/mg/render.ts';

let dir = '';
let video = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mg-test-'));
  video = join(dir, 'clip.mp4');
  // 8 s of colour bars with a tone: a real video file with sound.
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'testsrc=size=540x960:rate=30:duration=8',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=8',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', video]);
});
after(() => rm(dir, { recursive: true, force: true }));

interface Sent { url: string; name?: string; type: string; bytes: Buffer }

/** A fetch that records every upload and answers like the real service. */
function fakeFetch(sent: Sent[], groqStatus = 200) {
  return (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    let blob: Blob | null = null;
    let name: string | undefined;
    if (init?.body instanceof FormData) {
      const f = init.body.get('file');
      if (f instanceof File) { blob = f; name = f.name; }
    } else if (init?.body instanceof Blob) blob = init.body;
    assert.ok(blob, 'an upload carries a file');
    sent.push({ url: u, name, type: blob.type, bytes: Buffer.from(await blob.arrayBuffer()) });
    if (u.includes('groq')) {
      if (groqStatus !== 200) return new Response('{"error":{"message":"rate limited"}}', { status: groqStatus });
      return Response.json({ language: 'english', segments: [{ text: 'hello there', start: 0.5, end: 2 }], words: [{ word: 'hello', start: 0.5, end: 1 }, { word: 'there', start: 1.1, end: 2 }] });
    }
    return Response.json({ results: { channels: [{ alternatives: [{ words: [{ word: 'hi', punctuated_word: 'Hi.', start: 0.4, end: 0.9 }] }] }], utterances: [{ transcript: 'Hi.', start: 0.4, end: 0.9 }] } });
  }) as typeof fetch;
}

/** Saves an uploaded payload and checks with ffprobe that it is audio and nothing else. */
async function assertAudioOnly(s: Sent) {
  assert.equal(s.type, 'audio/ogg');
  if (s.name) assert.match(s.name, /\.ogg$/);
  assert.equal(s.bytes.subarray(0, 4).toString('latin1'), 'OggS', 'payload is an Ogg file');
  const file = join(dir, `sent-${Math.random().toString(36).slice(2)}.ogg`);
  await writeFile(file, s.bytes);
  const info = await probe(file);
  assert.equal(info.hasVideo, false, 'no video stream was uploaded');
  assert.equal(info.hasAudio, true);
}

test('only the extracted audio is uploaded to Groq, never the video', async () => {
  const sent: Sent[] = [];
  const t = await transcribeVideoAudio(video, { workDir: dir }, { fetch: fakeFetch(sent), groqKey: 'test' });
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /api\.groq\.com/);
  await assertAudioOnly(sent[0]);
  assert.ok(sent[0].bytes.length < 200_000, 'small audio, not the whole file');
  assert.equal(t.words.length, 2);
  assert.ok(t.audioSeconds.groq > 7);
  // Temp audio is gone; only the video and our test files are left.
  assert.deepEqual((await readdir(dir)).filter((f) => f.startsWith('audio-')), []);
});

test('large audio is split into chunks and timestamps are shifted by each chunk’s start', async () => {
  const sent: Sent[] = [];
  const t = await transcribeVideoAudio(video, { workDir: dir }, { fetch: fakeFetch(sent), groqKey: 'test', maxBytes: 1, chunkSeconds: 3 });
  assert.ok(sent.length >= 3, `expected 3 chunks, got ${sent.length}`);
  for (const s of sent) await assertAudioOnly(s);
  const starts = t.segments.map((s) => s.start);
  assert.equal(starts[0], 0.5);
  assert.ok(Math.abs(starts[1] - 3.5) < 0.1, `second chunk shifted: ${starts[1]}`);
  assert.ok(Math.abs(starts[2] - 6.5) < 0.1, `third chunk shifted: ${starts[2]}`);
});

test('on repeated 429s from Groq the same audio file goes to Deepgram', async () => {
  const sent: Sent[] = [];
  const t = await transcribeVideoAudio(video, { workDir: dir }, { fetch: fakeFetch(sent, 429), groqKey: 'g', deepgramKey: 'd', retries: 2, sleep: async () => {} });
  const groq = sent.filter((s) => s.url.includes('groq'));
  const dg = sent.filter((s) => s.url.includes('deepgram'));
  assert.equal(groq.length, 3, 'first try plus two retries');
  assert.equal(dg.length, 1);
  assert.ok(dg[0].bytes.equals(groq[0].bytes), 'Deepgram gets the same audio');
  for (const s of sent) await assertAudioOnly(s);
  assert.deepEqual(t.providers, ['deepgram']);
});

const segments = [
  { text: 'two years ago we were spending all our time on editing', start: 0.4, end: 3 },
  { text: 'what if you could do it faster?', start: 4, end: 6 },
  { text: 'number one: use ChatGPT for scripts', start: 8, end: 11 },
];
const good = { style: 'glow', items: [
  { template: 'keyword_glow', start: 0.4, end: 2.8, props: { lead: 'we were spending all our time on', keyword: 'editing', color: 'gold' } },
  { template: 'icon_pop', start: 4, end: 6, props: { icons: ['question', 'question', 'question'], layout: 'row', label: '' } },
  { template: 'split_wave', start: 8, end: 11, props: { heading: 'ChatGPT', text: 'use it for scripts' } },
] };

test('a valid plan is used as is', async () => {
  const r = await makeEditPlan(segments, 12, { complete: async () => '```json\n' + JSON.stringify(good) + '\n```' });
  assert.equal(r.fallback, false);
  assert.equal(r.plan.items.length, 3);
});

test('an invalid plan is retried once with its errors, then accepted when fixed', async () => {
  const asks: string[] = [];
  const bad = { style: 'glow', items: [good.items[0], { ...good.items[0], start: 1, end: 2 }] };
  const r = await makeEditPlan(segments, 12, {
    complete: async (messages) => {
      asks.push(messages.at(-1)!.content);
      return JSON.stringify(asks.length === 1 ? bad : good);
    },
  });
  assert.equal(asks.length, 2);
  assert.match(asks[1], /same template twice|less than 2.5s/);
  assert.equal(r.fallback, false);
});

test('a plan that fails twice falls back to captions only', async () => {
  let calls = 0;
  const r = await makeEditPlan(segments, 12, { complete: async () => (calls++, 'not json') });
  assert.equal(calls, 2);
  assert.equal(r.fallback, true);
  assert.equal(r.plan.style, 'captions');
  assert.deepEqual(r.plan.items.map((i) => i.template), ['caption_line', 'caption_line', 'caption_line']);
  assert.equal((await validatePlan(r.plan, 12)).ok, true);
});

test('only time ranges with effects are rendered', () => {
  assert.deepEqual(effectRanges(good, 12), [{ start: 0.4, end: 2.8 }, { start: 4, end: 6 }, { start: 8, end: 11 }]);
  assert.deepEqual(effectRanges(captionsPlan([{ text: 'a', start: 0, end: 1 }, { text: 'b', start: 1.2, end: 2 }], 5), 5), [{ start: 0, end: 2 }]);
});
