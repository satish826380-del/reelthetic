import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeMotion, highlightPreview, isMotionStyle, MOTION_STYLES, overlapsHighlight } from '../src/lib/motionStyles.ts';
import { captionsForFrame, fitBelowGraphic } from '../src/lib/captions.ts';
import { identity } from '../src/lib/clips.ts';
import type { Clip } from '../src/types.ts';
import { stylePlan } from '../server/mg/stylePlan.ts';
import { loadMG } from '../server/mg/registry.ts';
import { existsSync } from 'node:fs';

const segments = [{ start: 0, end: 2, text: 'Discover new ideas' }, { start: 4, end: 6, text: 'आपका पसंदीदा ऐप' }];

test('preview seeks through a split and respects source trims and speed', () => {
  const shot: Clip = { track: 'video', name: 'test', id: 'a', duration: 1, start: 0, inPoint: 4, speed: 1, volume: 1, transform: identity, keyframes: [] };
  const moment = { start: 4.5, end: 7 };
  const after = { ...shot, id: 'b', start: 1, inPoint: 5, speed: 2 };
  assert.equal(highlightPreview([shot, after], [moment]), 1.5);
  assert.equal(highlightPreview([shot], [moment]), 0.75);
  assert.equal(overlapsHighlight({ ...after, inPoint: 7 }, moment), false);
  assert.equal(highlightPreview([{ ...shot, inPoint: 8 }], [moment]), undefined);
});
const items = segments.map(({ start, end, text }) => ({ start, end, template: 'keyword_glow', props: { keyword: text.split(' ').at(-1) } }));

test('all gallery styles have previews and distinct valid animations for both highlights', async () => {
  const registry = await loadMG();
  for (const style of Object.keys(MOTION_STYLES)) {
    assert.ok(isMotionStyle(style));
    assert.ok(existsSync('public/motion/' + style + '.jpg'));
    assert.ok(existsSync('public/motion/' + style + '.mp4'));
    const { plan, moments } = await stylePlan(style, { items }, segments, 5);
    assert.equal(plan.style, style);
    assert.equal(plan.safeLayout, true);
    assert.notEqual(plan.items[0].template, plan.items[1].template);
    assert.deepEqual(moments, [{ start: 0, end: 2 }, { start: 4, end: 5 }]);
    assert.ok(plan.items.every((i) => registry.STYLES[style].templates.includes(i.template)));
    assert.match(JSON.stringify(plan), /ideas/);
    assert.match(JSON.stringify(plan), /ऐप/);
  }
  assert.equal(isMotionStyle('constructor'), false);
});

test('speech anchors follow keywords, fill long gaps, and leave silence alone', async () => {
  const words = Array.from({ length: 54 }, (_, i) => ({
    word: i === 9 ? 'Design!' : 'शब्द', start: i * 0.4, end: i * 0.4 + 0.32,
  }));
  const seed = { items: [{ template: 'keyword_glow', start: 0, end: 5, props: { keyword: 'design' } }] };
  const { plan, moments } = await stylePlan('orbit', seed, [], 32, words);
  assert.ok(moments.length >= 5);
  assert.ok(plan.items.some(it => it.props?.word === 'Design!' && it.start < 3.6 && it.end > 3.6 && it.start > 3));
  assert.ok(moments.every((m, i) => m.end < 24 && (!i || (moments[i - 1].end <= m.start && m.start - moments[i - 1].start < 7))));
});

test('caption visibility follows source time and resumes after a highlight without changing the track', () => {
  const shot: Clip = { track: 'video', name: 'test', id: 'a', duration: 3, start: 2, inPoint: 4, speed: 2, volume: 1, transform: identity, keyframes: [],
    motion: { style: 'orbit', url: 'sample', moments: [{ start: 5, end: 7 }], showCaptions: false } };
  const captions: Clip[] = [{ ...shot, track: 'text', text: 'Speech' }];
  assert.equal(activeMotion(shot, 2.49), false);
  assert.equal(activeMotion(shot, 2.5), true);
  assert.deepEqual(captionsForFrame(shot, 3, captions, 360, 640), []);
  assert.equal(captionsForFrame(shot, 3.5, captions, 360, 640), captions);
});

test('rotated caption corners stay below graphics and inside the frame at preview and export sizes', () => {
  for (const k of [1, 3]) for (const rotation of [0, 32, 90, -12]) {
    const box = { ax: 0.45, ay: 0.3, x0: -210 * k, x1: 130 * k, y0: -80 * k, y1: 110 * k };
    const t = fitBelowGraphic({ ...identity, scale: 2, rotation, y: -30 }, box, 360 * k, 640 * k, 0.61);
    const a = rotation * Math.PI / 180;
    for (const x of [box.x0, box.x1]) for (const y of [box.y0, box.y1]) {
      const u = box.ax + t.x / 100 + t.scale * (x * Math.cos(a) - y * Math.sin(a)) / (360 * k);
      const v = box.ay + t.y / 100 + t.scale * (x * Math.sin(a) + y * Math.cos(a)) / (640 * k);
      assert.ok(u >= 0.0799 && u <= 0.9201 && v >= 0.6099 && v <= 0.8901);
    }
  }
});

test('caption fallback still produces the selected graphics, without empty or overlapping beats', async () => {
  const { plan } = await stylePlan('red_podcast', { items: [0, 1, 4].map(start => ({ template: 'caption_line', start, end: start + 1 })) }, segments, 6);
  assert.deepEqual(Array.from(plan.items, i => i.template), ['rp_split', 'rp_bars']);
  await assert.rejects(stylePlan('red_podcast', { items: [] }, [], 10), /No speech/);
});
