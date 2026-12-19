import type { MotionStyle } from '../../src/lib/motionStyles.ts';
import type { Segment, Word } from './audio.ts';
import { validatePlan, type EditPlan, type PlanItem } from './registry.ts';

/** Retain the chosen moments and spoken words, but use the selected pack's own animations. */
function design(style: MotionStyle, line: Segment, highlight: unknown, alternate: boolean) {
  const words = line.text.trim().split(/\s+/);
  const hit = words.findIndex((w) => normalize(w) === normalize(highlight));
  const index = hit >= 0 ? hit : words.reduce((best, w, i) => w.length > words[best].length ? i : best, 0);
  const word = words[index];
  const lead = words.slice(Math.max(0, index - 3), index).join(' ');
  const text = words.slice(Math.max(0, index - 3), index + 3).join(' ');
  const effect = (template: string, props: Record<string, unknown>) => ({ template, props });
  const tail = words.slice(index + 1, index + 3).join(' ');
  switch (style) {
    case 'orbit': return effect(alternate ? 'orbit_pulse' : 'orbit_rings', { word });
    case 'kinetic': return effect(alternate ? 'tape_wipe' : 'tape_slam', { word });
    case 'luxury_dark': return alternate ? effect('lx_divider_title', { title: word, sub: tail }) : effect('lx_gold_word', { lead, word });
    case 'retro_vhs': return alternate ? effect('vhs_glitch_word', { word }) : effect('vhs_title', { text: word, sub: tail });
    case 'bold': return alternate ? effect('bold_captions', { text: words.slice(Math.max(0, index - 2), index + 1).join(' '), highlight: [word] }) : effect('bold_banner', { text: word, sub: tail });
    case 'minimal': return alternate ? effect('min_caption', { text, bold: word }) : effect('min_title', { title: word, subtitle: tail, dim: false });
    case 'red_podcast': return alternate ? effect('rp_bars', { text, y: 0.28 }) : effect('rp_split', { lead, keyword: word });
    case 'electric_blue': return alternate ? effect('eb_scan', { text }) : effect('eb_keyword', { lead, keyword: word, y: 0.38 });
    case 'cinematic_doc': return alternate ? effect('cd_paper_strips', { text }) : effect('cd_title', { title: word, sub: tail });
    case 'editorial_serif': return alternate ? effect('ed_glass_pill', { text: word }) : effect('ed_caption', { text, accent: word, y: 0.32 });
    case 'echo_type': return effect(alternate ? 'et_split' : 'et_echo', { word });
    case 'pastel_pop': return alternate ? effect('pp_sticker', { text: word }) : effect('pp_marker_caption', { text, highlight: [word], y: 0.34 });
    case 'saas_ui': return alternate ? effect('ui_tag_title', { tag: lead, title: word }) : effect('ui_notification', { app: lead, title: word, body: tail });
    case 'realtor_hud': return alternate ? effect('rh_callout', { label: word }) : effect('rh_big_word', { top: lead, word, sub: words.slice(index + 1, index + 4).join(' ') });
    case 'retro_print': return alternate ? effect('rt_title', { text: word }) : effect('rt_stamp', { text: word, y: 0.38 });
    case 'mono_editorial': return alternate ? effect('mn_typed_line', { text: lead, emphasis: word }) : effect('mn_icon_3d', { word, icon: 'bulb' });
  }
}

const normalize = (word: unknown) => String(word ?? '').normalize().toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const focusOf = (item: PlanItem) => item.props?.keyword ?? item.props?.number ?? item.props?.heading ?? item.props?.word;

/** Anchor planned keywords to speech, then fill sparse stretches with other spoken words. */
function timedHighlights(plan: EditPlan, words: Word[], duration: number) {
  const speech = words.filter(w => normalize(w.word) && w.end > w.start && w.start < duration).sort((a, b) => a.start - b.start);
  const picks: { start: number; end: number; line: Segment; focus: string }[] = [];
  const startOf = (w: Word) => Math.max(0, Math.min(w.start - 0.38, duration - 1.5));
  const available = (w: Word, spacing: number) => picks.every(p => Math.abs(p.start - startOf(w)) >= spacing);
  function pick(w: Word) {
    const start = startOf(w);
    const end = Math.min(duration, start + 2.45, Math.max(start + 1.85, w.end + 0.8));
    const i = speech.indexOf(w);
    let a = i, b = i;
    while (a > 0 && i - a < 2 && speech[a].start - speech[a - 1].end < 0.45) a--;
    while (b + 1 < speech.length && b - i < 2 && speech[b + 1].start - speech[b].end < 0.45) b++;
    const text = speech.slice(a, b + 1).map(v => v.word).join(' ');
    picks.push({ start, end, line: { start, end, text }, focus: w.word });
  }
  for (const item of plan.items) {
    const focus = normalize(focusOf(item));
    const match = speech.find(w => w.start >= item.start - 0.15 && w.start < item.end + 0.15 && normalize(w.word) === focus);
    if (match && available(match, 3)) pick(match);
  }
  const score = (w: Word) => Math.min(10, normalize(w.word).length) + (/\d/.test(w.word) ? 6 : 0) + Math.min(1, w.end - w.start);
  for (const word of speech) {
    if (!available(word, 3.45)) continue;
    const pool = speech.filter(w => w.start >= word.start && w.start < word.start + 1.25 && available(w, 3.45));
    pick(pool.reduce((best, w) => score(w) > score(best) ? w : best));
  }
  return picks.sort((a, b) => a.start - b.start);
}

export async function stylePlan(style: MotionStyle, plan: EditPlan, segments: Segment[], duration: number, words: Word[] = []) {
  const lines = segments.filter((s) => s.text.trim() && s.end > s.start);
  const items: PlanItem[] = [];
  const moments: { start: number; end: number }[] = [];
  const highlights: { start: number; end: number; line: Segment; focus: unknown }[] = timedHighlights(plan, words, duration);
  if (!highlights.length) for (const item of [...plan.items].sort((a, b) => a.start - b.start)) {
    const previous = highlights.at(-1);
    if (previous && item.start < previous.start + 3) continue;
    const line = lines.find((s) => s.start <= item.start && s.end > item.start)
      ?? lines.find((s) => s.start < item.end && s.end > item.start);
    if (!line) continue;
    const start = Math.max(0, item.start);
    const end = Math.min(duration, start + 3, Math.max(start + 1.6, item.end));
    if (start >= end) continue;
    highlights.push({ start, end, line, focus: focusOf(item) });
  }
  for (const { start, end, line, focus } of highlights) {
    const effect = design(style, line, focus, moments.length % 2 === 1);
    items.push({ start, end, ...effect });
    moments.push({ start, end });
  }
  if (!moments.length) throw new Error('No speech found. Check the spoken language and try again.');
  const checked = await validatePlan({ style, items, safeLayout: true }, duration);
  if (!checked.ok) throw new Error(checked.errors.join(', '));
  return { plan: checked.plan, moments };
}
