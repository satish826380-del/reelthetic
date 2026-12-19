/**
 * Prepare job: pause parsing, face-track smoothing and summary, Hinglish romanisation, and (when Chrome
 * and a talking-head clip are available) the real face/person analysis in headless Chrome.
 *   TEST_TALKING_HEAD=path/to/talking-head.mp4 npm test
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FFMPEG, probe } from '../server/media/ffmpeg.ts';
import { faceSummary, parseSilences, smoothFaces, type RawFace } from '../worker/analysis.ts';
import { toHinglish } from '../worker/prepare.ts';
import { analyseVision, maskSize } from '../worker/vision.ts';

test('pauses from silencedetect, including one still open at the end', () => {
  const log = `[silencedetect @ 0x1] silence_start: 1.25\n[silencedetect @ 0x1] silence_end: 2.0 | silence_duration: 0.75\n` +
    `[silencedetect @ 0x1] silence_start: 3.9\n[silencedetect @ 0x1] silence_end: 4.0 | silence_duration: 0.1\n[silencedetect @ 0x1] silence_start: 9.5\n`;
  assert.deepEqual(parseSilences(log, 10), [
    { start: 1.25, end: 2, duration: 0.75 },
    { start: 9.5, end: 10, duration: 0.5 },
  ]);
});

test('face track: short gaps are bridged, long gaps stay empty, jitter is smoothed', () => {
  const raw: RawFace[] = [];
  for (let i = 0; i < 40; i++) {
    const t = i / 10;
    if ((i >= 10 && i < 13) || (i >= 25 && i < 35)) raw.push([t, null]); // a 0.3 s and a 1 s gap
    else raw.push([t, 0.4 + (i % 2 ? 0.02 : -0.02), 0.2, 0.2, 0.12, 0.9]); // jittering left/right
  }
  const s = smoothFaces(raw);
  assert.notEqual(s[11][1], null, 'short gap bridged');
  assert.equal(s[30][1], null, 'long gap kept');
  const xs = s.slice(2, 9).map((b) => b[1] as number);
  assert.ok(Math.max(...xs) - Math.min(...xs) < 0.02, 'jitter reduced');
  const sum = faceSummary(s, 0.1);
  assert.equal(sum.samples, 40);
  assert.equal(sum.coverage, 0.75);
  assert.equal(sum.no_face.length, 1);
  assert.equal(sum.no_face[0].start, 2.5);
  assert.ok(Math.abs((sum.center_x as number) - 0.5) < 0.01);
});

test('Hinglish: Hindi words come back in Latin letters, timing kept', () => {
  const t = toHinglish({ text: 'यह असली है', language: 'hindi', duration: 1, segments: [{ text: 'यह असली है', start: 0, end: 1 }],
    words: [{ word: 'यह', start: 0, end: 0.2 }, { word: 'असली', start: 0.2, end: 0.6 }, { word: 'है', start: 0.6, end: 1 }] });
  assert.ok(t.words.every((w) => /^[\p{Script=Latin}\s'-]+$/u.test(w.word)), JSON.stringify(t.words));
  assert.deepEqual(t.words.map((w) => w.start), [0, 0.2, 0.6]);
});

test('mask size keeps the shape with an even short side of 288', () => {
  assert.deepEqual(maskSize(540, 960), { width: 288, height: 512 });
  assert.deepEqual(maskSize(960, 540), { width: 512, height: 288 });
});

const clip = process.env.TEST_TALKING_HEAD;
test('face track and person masks on a real talking head', { skip: !clip && 'set TEST_TALKING_HEAD to a talking-head video', timeout: 300_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'reel-vision-'));
  try {
    const proxy = join(dir, 'proxy.mp4');
    // 6 s of it as a 540p proxy, like the prepare job makes.
    execFileSync(FFMPEG, ['-v', 'error', '-y', '-t', '6', '-i', clip!, '-vf', 'scale=540:-2,fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-g', '30', '-an', proxy]);
    const info = await probe(proxy);
    const mask = join(dir, 'mask.mp4');
    const r = await analyseVision(proxy, { width: info.video!.width, height: info.video!.height }, 30, mask, () => {});
    assert.ok(r.mask.frames >= 175, `frames ${r.mask.frames}`);
    assert.ok(existsSync(mask) && statSync(mask).size > 1000);
    const m = await probe(mask);
    assert.equal(m.video?.width, r.mask.width);
    assert.ok(Math.abs(m.duration - 6) < 0.2, `mask duration ${m.duration}`);
    const found = r.face.boxes.filter((b) => b[1] !== null);
    assert.ok(r.face.boxes.length >= 59 && found.length / r.face.boxes.length > 0.8, `face coverage ${found.length}/${r.face.boxes.length}`);
    // The face sits in the upper half of a talking-head frame.
    const f = found[0] as number[];
    assert.ok(f[2] + f[4] / 2 < 0.6, `face centre y ${f[2] + f[4] / 2}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ffmpeg is available for the prepare job', () => {
  assert.doesNotThrow(() => execFileSync(FFMPEG, ['-version'], { stdio: 'ignore' }));
});
