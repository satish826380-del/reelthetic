import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPTION_PRESETS, drawCaption, hasDepth, layerOf } from '../src/lib/captions.ts';
import { identity } from '../src/lib/clips.ts';
import type { Clip } from '../src/types.ts';

const clip: Clip = {
  id: 'sample', track: 'text', name: 'Caption', text: 'See *this* now',
  start: 0, duration: 2, speed: 1, volume: 1, inPoint: 0, transform: identity, keyframes: [],
};

// Exercise the same foreground and background drawing passes used for preview and export.
const noop = () => {};
const context = {
  save: noop, restore: noop, translate: noop, rotate: noop, scale: noop, beginPath: noop,
  rect: noop, roundRect: noop, clip: noop, fillRect: noop, fill: noop, stroke: noop,
  fillText: noop, strokeText: noop, createLinearGradient: () => ({ addColorStop: noop }),
  measureText: (text: string) => ({ width: text.length * 10 }),
} as unknown as CanvasRenderingContext2D;

test('existing styles retain their default layer', () => {
  assert.equal(layerOf({ captionStyle: 'subtitle' }), 'front');
  assert.equal(layerOf({ captionStyle: 'sandwich' }), 'behind');
  assert.equal(layerOf({ captionStyle: 'bounce-stack' }), 'behind');
  assert.equal(hasDepth({ ...clip, layer: 'behind', text: '' }), false);
});

test('every style can render behind the speaker and return entirely to the front', () => {
  for (const { id, depth } of CAPTION_PRESETS) {
    const caption: Clip = { ...clip, captionStyle: id, layer: 'behind' };
    const paint = (pass: 'front' | 'behind' | 'all') => drawCaption(context, caption, 1.5, 360, 640, pass);
    const total = paint('all');
    assert.equal(hasDepth(caption), true, id);
    assert.ok(paint('behind') > 0, id);
    assert.equal(paint('behind') + paint('front'), total, id);
    if (!depth) assert.equal(paint('front'), 0, id);
    caption.layer = 'front';
    assert.equal(hasDepth(caption), false, id);
    assert.equal(paint('behind'), 0, id);
    assert.equal(paint('front'), total, id);
  }
});
