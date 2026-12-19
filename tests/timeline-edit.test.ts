import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timelineFromEditor } from '../src/lib/timeline/fromEditor.ts';
import { parseTimeline, TIMELINE } from '../src/lib/timeline/schema.ts';
import { timelineToEditor } from '../src/lib/timeline/toEditor.ts';
import type { Clip } from '../src/types.ts';

const saved = TIMELINE.parse({
  preset_id: 'r1-blue-depth-word',
  preset_version: 2,
  variant: 'talking-advice',
  source: { media_id: 'm1', fps: 30 },
  shots: [
    { id: 's1', src_in: 0, src_out: 2, zoom_from: 1, zoom_to: 1.1, anchor_y: 0.4 },
    { id: 's2', src_in: 3, src_out: 5.5, pop: true, bw: true },
  ],
  elements: [
    { id: 'e1', type: 'caption', start: 0.2, end: 1.4, text: 'hello there', props: { style: 'subtitle', color: null } },
    { id: 'e2', type: 'depth_text', start: 2.1, end: 3, layer: 'behind_person', text: 'luxury', props: { size: 0.3 } },
  ],
  transitions: [{ type: 'whip', at: 2, duration: 0.3 }],
  sfx: [{ sfx_id: 'swish-whoosh-01', t: 2, db: -9, offset_ms: -150 }, { sfx_id: 'camera-flash-01', t: 3, db: -12, offset_ms: 0, trim_s: 0.7 }],
  grade: { exposure: 0.2, saturation: 0.9 },
  loudness: { target_lufs: -14, true_peak: -1 },
});

const ctx = {
  media: (id: string) => (id === 'm1' ? { url: '/api/files/m1', duration: 30, name: 'raw.mp4' } : undefined),
  sfx: (id: string) => ({ url: `/api/files/sfx/${id}.mp3`, duration_s: id === 'camera-flash-01' ? 6.5 : 0.86, name: `${id}.mp3` }),
};

const back = (clips: Clip[], header: ReturnType<typeof timelineToEditor>['header']) => {
  const { timeline } = timelineFromEditor(clips, '9:16', () => undefined, header);
  const parsed = parseTimeline(timeline);
  assert.ok(parsed.ok, parsed.ok ? '' : parsed.errors.join('\n'));
  return parsed.timeline;
};

test('a saved timeline survives loading into the editor and saving again unchanged', () => {
  const { clips, header, aspect, warnings } = timelineToEditor(saved, ctx);
  assert.equal(aspect, '9:16');
  assert.deepEqual(warnings, []);
  assert.equal(clips.filter((c) => c.track === 'video').length, 2);
  assert.equal(clips.filter((c) => c.track === 'fx').length, 3);
  const t = back(clips, header);
  assert.deepEqual(t.shots, saved.shots);
  assert.deepEqual(t.elements, saved.elements);
  assert.deepEqual(t.transitions, saved.transitions);
  assert.deepEqual(t.sfx, saved.sfx);
  assert.deepEqual(t.grade, saved.grade);
  assert.equal(t.preset_id, 'r1-blue-depth-word');
  assert.equal(t.variant, 'talking-advice');
});

test('editor edits land in the timeline: trim, move, delete, retype, fixed caption words', () => {
  const { clips, header } = timelineToEditor(saved, ctx);
  const edited = clips
    .filter((c) => c.id !== 'tr-0' || true)
    .map((c): Clip => {
      if (c.id === 's2') return { ...c, duration: 2 }; // trimmed end
      if (c.id === 'e1') return { ...c, text: 'hello their'.replace('their', 'there!') }; // word fixed, timing kept
      if (c.id === 'e2') return { ...c, start: 2.5, duration: 0.5 }; // moved
      if (c.id === 'tr-0') return { ...c, tl: { kind: 'transition', data: { ...c.tl!.data, type: 'flash' } } }; // retyped
      return c;
    })
    .filter((c) => c.id !== 'sfx-1-camera-flash-01'); // deleted
  const t = back(edited, header);
  assert.equal(t.shots[1].src_out, 5);
  assert.equal(t.shots[1].pop, true);
  assert.equal(t.elements[0].text, 'hello there!');
  assert.equal(t.elements[0].start, 0.2);
  assert.equal(t.elements[0].end, 1.4);
  assert.equal(t.elements[1].start, 2.5);
  assert.deepEqual(t.elements[1].props, { size: 0.3 });
  assert.equal(t.transitions[0].type, 'flash');
  assert.deepEqual(t.sfx.map((s) => s.sfx_id), ['swish-whoosh-01']);
});
