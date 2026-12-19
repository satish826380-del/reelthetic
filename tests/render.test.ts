/**
 * Render worker: builds the ffmpeg graph for a timeline and renders it for real on generated media.
 * Checks the output spec (size, fps, length), loudness (target LUFS, true peak) and the report.
 * Skipped when ffmpeg isn't installed.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { FFMPEG, run } from '../server/media/ffmpeg.ts';
import { parseTimeline } from '../src/lib/timeline/schema.ts';
import { audioArgs, pacing, parseLoudnorm, renderArgs, type Inputs } from '../worker/graph.ts';
import { makeReport } from '../worker/report.ts';

let haveFfmpeg = true;
try {
  execFileSync(FFMPEG, ['-version'], { stdio: 'ignore' });
} catch {
  haveFfmpeg = false;
}

const dir = mkdtempSync(join(tmpdir(), 'reel-render-'));
const src = join(dir, 'src.mp4');
const click = join(dir, 'click.wav');
const font = ['C:/Windows/Fonts/arialbd.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf'].find(existsSync);

before(() => {
  if (!haveFfmpeg) return;
  // 6 s of 720x1280 picture with a tone that pauses now and then, like speech.
  execFileSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30:duration=6',
    '-f', 'lavfi', '-i', "sine=f=200:duration=6,volume='if(lt(mod(t,1.5),1.1),0.5,0.02)':eval=frame",
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', src]);
  execFileSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=1200:duration=0.4,afade=t=out:st=0.05:d=0.35', click]);
});
after(() => rmSync(dir, { recursive: true, force: true }));

const timeline = () => {
  const r = parseTimeline({
    preset_id: 'test', preset_version: 1, variant: null,
    source: { media_id: 'm1', fps: 30 },
    format: { width: 540, height: 960, fps: 30 },
    shots: [
      { id: 's1', src_in: 0, src_out: 1.6, zoom_from: 1, zoom_to: 1.15, anchor_x: 0.5, anchor_y: 0.35 },
      { id: 's2', src_in: 2, src_out: 3.4, pop: true },
      { id: 's3', src_in: 4, src_out: 5.5, zoom_from: 1.2, zoom_to: 1, bw: true },
    ],
    elements: [
      { id: 'c1', type: 'caption', start: 0.1, end: 1.5, text: "it's 100% real: \"quotes\", commas" },
      { id: 'k1', type: 'keyword', start: 1.6, end: 3, text: 'FINAL', props: { color: '#FFD400' } },
      { id: 'h1', type: 'caption', start: 3, end: 4.4, text: 'यह असली है', layer: 'behind_person' },
      { id: 'x1', type: 'scene', start: 1, end: 2 },
    ],
    transitions: ['whip', 'flash'].map((type, i) => ({ type, at: [1.6, 3][i], duration: 0.2 })).concat([
      { type: 'glitch', at: 0.5, duration: 0.2 }, { type: 'zoomblur', at: 4, duration: 0.2 }, { type: 'softpush', at: 2.5, duration: 0.2 },
    ]),
    sfx: [{ sfx_id: 'click-01', t: 1.6, db: -3, offset_ms: -50 }, { sfx_id: 'click-01', t: 2.4, db: -6, offset_ms: 0, trim_s: 0.1 }, { sfx_id: 'missing-01', t: 3, db: 0, offset_ms: 0 }],
    grade: { exposure: 0.2, contrast: 1.1, saturation: 0.9, wb: [1.02, 1, 0.96], shadow_tint: [0, 0.03, 0.06], vignette: 0.3 },
    loudness: { target_lufs: -14, true_peak: -1 },
  });
  assert.ok(r.ok, r.ok ? '' : r.errors.join('\n'));
  return r.timeline;
};

test('timeline schema rejects bad shots and fills defaults', () => {
  const bad = parseTimeline({ source: { media_id: 'm' }, shots: [{ id: 'a', src_in: 2, src_out: 1 }] });
  assert.equal(bad.ok, false);
  const good = parseTimeline({ source: { media_id: 'm' }, shots: [{ id: 'a', src_in: 0, src_out: 1 }] });
  assert.ok(good.ok);
  if (good.ok) {
    assert.deepEqual(good.timeline.format, { width: 1080, height: 1920, fps: 30 });
    assert.equal(good.timeline.loudness.target_lufs, -14);
  }
});

test('pacing: cuts per minute and median shot length', () => {
  const p = pacing(timeline());
  assert.equal(p.shots, 3);
  assert.equal(p.median_shot_s, 1.5);
  assert.equal(p.cuts_per_min, +((2 / 4.5) * 60).toFixed(2));
});

test('renders a timeline to spec with two-pass loudness', { skip: !haveFfmpeg && 'ffmpeg not installed', timeout: 180_000 }, async () => {
  const t = timeline();
  const inputs: Inputs = {
    media: { m1: { path: src, hasAudio: true } },
    sfx: { 'click-01': click },
    fonts: { latin: font ?? '' },
    textFile: (id, text) => {
      const p = join(dir, `${id}.txt`);
      writeFileSync(p, text, 'utf8');
      return p;
    },
  };
  const measured = parseLoudnorm((await run(FFMPEG, audioArgs(t, inputs).args)).stderr);
  const out = join(dir, 'out.mp4');
  const { plan, args } = renderArgs(t, inputs, measured, { type: 'preview' }, out);
  await run(FFMPEG, args);
  const report = await makeReport(out, t, plan.warnings);

  assert.equal(report.resolution, '540x960');
  assert.equal(report.fps, 30);
  assert.ok(Math.abs(report.duration_s - 4.5) < 0.1, `duration ${report.duration_s}`);
  assert.ok(report.integrated_lufs !== null && Math.abs(report.integrated_lufs + 14) < 1.5, `LUFS ${report.integrated_lufs}`);
  assert.ok(report.true_peak_dbtp !== null && report.true_peak_dbtp <= -0.5, `true peak ${report.true_peak_dbtp}`);
  assert.ok(report.mean_luma > 0.05 && report.mean_luma < 0.95);
  assert.ok(report.warnings.some((w) => w.includes('missing-01')));
  assert.ok(report.warnings.some((w) => w.includes('behind the person')));
  assert.ok(report.warnings.some((w) => w.includes('scene')));
});
