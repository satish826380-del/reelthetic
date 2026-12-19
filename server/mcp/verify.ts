/**
 * Compares a render report with a style preset's `verify` block. Rules come as [min, max],
 * { target, tol }, { max } or { min }. Each check is OK, CHECK (out of range) or NOT MEASURED.
 */

export interface Check {
  key: string;
  value: number | null;
  target: string;
  status: 'OK' | 'CHECK' | 'NOT MEASURED';
}

/** Report field (0..255 picture numbers, LUFS, ...) for each verify key presets use. */
function measured(report: Record<string, unknown>, key: string): number | null {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const [w, h] = String(report.resolution ?? '').split('x').map(Number);
  switch (key) {
    case 'width': return Number.isFinite(w) ? w : null;
    case 'height': return Number.isFinite(h) ? h : null;
    case 'fps': return num(report.fps);
    case 'duration': case 'duration_s': return num(report.duration_s);
    case 'cuts_per_min': return num(report.cuts_per_min);
    case 'median_shot_s': case 'median_shot': return num(report.median_shot_s);
    case 'luma': case 'mean_luma': return num(report.luma_255);
    case 'contrast': return num(report.contrast_255);
    case 'saturation': return num(report.saturation);
    case 'r_minus_b': case 'warmth': return num(report.r_minus_b_255);
    case 'lufs': case 'integrated_lufs': return num(report.integrated_lufs);
    case 'true_peak': case 'true_peak_dbtp': return num(report.true_peak_dbtp);
    case 'lra': case 'loudness_range': return num(report.loudness_range_lu);
    default: return num(report[key]);
  }
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);

function judge(rule: unknown, v: number): { ok: boolean; target: string } | null {
  if (Array.isArray(rule) && rule.length === 2 && rule.every((x) => typeof x === 'number')) {
    const [a, b] = rule as [number, number];
    return { ok: v >= a - 1e-9 && v <= b + 1e-9, target: a === b ? fmt(a) : `${fmt(a)}–${fmt(b)}` };
  }
  if (rule && typeof rule === 'object') {
    const r = rule as { target?: number; tol?: number; max?: number; min?: number };
    if (typeof r.target === 'number') {
      const tol = typeof r.tol === 'number' ? r.tol : 0;
      return { ok: Math.abs(v - r.target) <= tol + 1e-9, target: `${fmt(r.target)} ± ${fmt(tol)}` };
    }
    if (typeof r.max === 'number' || typeof r.min === 'number') {
      const ok = (typeof r.max !== 'number' || v <= r.max + 1e-9) && (typeof r.min !== 'number' || v >= r.min - 1e-9);
      return { ok, target: [typeof r.min === 'number' && `≥ ${fmt(r.min)}`, typeof r.max === 'number' && `≤ ${fmt(r.max)}`].filter(Boolean).join(' and ') };
    }
  }
  if (typeof rule === 'number') return { ok: Math.abs(v - rule) < 1e-6, target: fmt(rule) };
  return null;
}

export function verifyReport(report: Record<string, unknown>, verify: Record<string, unknown> | null | undefined): Check[] {
  if (!verify) return [];
  return Object.entries(verify).map(([key, rule]) => {
    const v = measured(report, key);
    const describe = judge(rule, v ?? 0);
    if (v === null || !describe) return { key, value: v, target: describe?.target ?? JSON.stringify(rule), status: 'NOT MEASURED' as const };
    return { key, value: Math.round(v * 1000) / 1000, target: describe.target, status: describe.ok ? ('OK' as const) : ('CHECK' as const) };
  });
}
