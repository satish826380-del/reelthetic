import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compactPreset } from '../server/styles.ts';

test('what Claude is sent leaves out where a style came from', () => {
  const kept = { core_rules: { a: 1 }, captions: { size: 62 }, limits: ['x'] };
  const sent = compactPreset({ preset_id: 'x', version: 4, source: { account: 'someone' }, measured_reference: {}, approved: {}, changelog: ['v1'], ...kept });
  assert.deepEqual(sent, kept);
});

test('a style with its own engine keeps its sound levels, and its archive details stay out', () => {
  const sfx = { files: { pop: 'sfx/pop.mp3' }, events: { cut: ['swish', -20] } };
  assert.deepEqual(compactPreset({ preset_id: 'x', engine: { file: 'engine.zip' }, sfx }), { sfx });
});
