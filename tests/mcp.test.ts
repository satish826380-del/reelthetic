import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tokens, validateTimeline, type ValidationContext } from '../server/mcp/validate.ts';
import { verifyReport } from '../server/mcp/verify.ts';

const words = 'so today I want to show you the best condo in town'.split(' ').map((w, i) => ({ word: w, start: i * 0.4, end: i * 0.4 + 0.35 }));
const ctx: ValidationContext = { mediaIds: new Set(['m1']), sfxIds: new Set(['pop-01']), transcripts: new Map([['m1', words]]) };
const base = {
  source: { media_id: 'm1' },
  shots: [{ id: 's1', src_in: 0, src_out: 2 }, { id: 's2', src_in: 2.4, src_out: 4.4 }],
  elements: [] as unknown[],
};

test('tokens: lowercase words, punctuation and stars removed, Hindi kept', () => {
  assert.deepEqual(tokens('So *today*, I want—to!'), ['so', 'today', 'i', 'want', 'to']);
  assert.deepEqual(tokens('नमस्ते दोस्तों'), ['नमस्ते', 'दोस्तों']);
});

test('a clean timeline passes', () => {
  const r = validateTimeline({ ...base, elements: [{ id: 'e1', type: 'caption', start: 0, end: 1.5, text: 'So today I want' }], transitions: [{ type: 'whip', at: 2 }], sfx: [{ sfx_id: 'pop-01', t: 0.5 }] }, ctx);
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
  assert.equal(r.duration_s, 4);
});

test('catches bad ids, invented and reordered words, overlaps and the safe zone', () => {
  const r = validateTimeline({
    ...base,
    shots: [...base.shots, { id: 's3', src_in: 0, src_out: 1, media_id: 'nope' }],
    elements: [
      { id: 'e1', type: 'caption', start: 0, end: 1.5, text: 'so today amazing' },
      { id: 'e2', type: 'caption', start: 1, end: 1.9, text: 'want I' },
      { id: 'e3', type: 'keyword', start: 2.5, end: 3, text: 'luxury', props: { y: 0.9 } },
    ],
    transitions: [{ type: 'flash', at: 1.1 }],
    sfx: [{ sfx_id: 'whoosh-99', t: 1 }],
  }, ctx);
  const all = r.errors.join('\n');
  assert.equal(r.ok, false);
  assert.match(all, /shots\.2\.media_id/);
  assert.match(all, /whoosh-99/);
  assert.match(all, /caption e1: "amazing" is not in the transcript/);
  assert.match(all, /caption e2: .*out of order/);
  assert.match(all, /Captions e1 and e2 overlap/);
  assert.match(all, /keyword e3: "luxury"/);
  assert.match(all, /e3: .*safe zone/);
  assert.match(r.warnings.join('\n'), /not on a cut/);
});

test('captions must match what is said at that time, even across a cut', () => {
  // Output 2.0–2.6 s shows source 2.4–3.0 s, where "show you" is said.
  const ok = validateTimeline({ ...base, elements: [{ id: 'e1', type: 'caption', start: 2.0, end: 2.6, text: 'show you' }] }, ctx);
  assert.deepEqual(ok.errors, []);
  const wrong = validateTimeline({ ...base, elements: [{ id: 'e1', type: 'caption', start: 0, end: 0.5, text: 'best condo' }] }, ctx);
  assert.match(wrong.errors.join('\n'), /doesn't match what is said/);
});

test('schema errors come back as errors', () => {
  const r = validateTimeline({ source: { media_id: 'm1' }, shots: [] }, ctx);
  assert.equal(r.ok, false);
  assert.ok(r.errors.length > 0);
});

test('verify: report against preset targets', () => {
  const report = { resolution: '1080x1920', fps: 30, integrated_lufs: -14.2, true_peak_dbtp: -1.4, cuts_per_min: 28, luma_255: 80, contrast_255: 47, saturation: 0.25, r_minus_b_255: -3 };
  const checks = verifyReport(report, {
    width: [1080, 1080], cuts_per_min: [32, 50], luma: { target: 74.6, tol: 10 }, lufs: { target: -14, tol: 0.5 }, true_peak: { max: -0.9 }, r_minus_b: [-12, 4], longest_blur_s: { max: 0.35 },
  });
  const by = Object.fromEntries(checks.map((c) => [c.key, c.status]));
  assert.deepEqual(by, { width: 'OK', cuts_per_min: 'CHECK', luma: 'OK', lufs: 'OK', true_peak: 'OK', r_minus_b: 'OK', longest_blur_s: 'NOT MEASURED' });
});
