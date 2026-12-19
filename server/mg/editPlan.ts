/**
 * Turns a transcript into an edit plan. The model only picks templates and fills their props;
 * the plan is checked with MG.validate, retried once with the errors, and replaced by plain
 * captions if it still fails. Only text is sent: segment text with start and end times.
 */
import Anthropic from '@anthropic-ai/sdk';
import { MG_CONFIG } from './config.ts';
import { jevPlan } from './jev.ts';
import type { Segment } from './audio.ts';
import { loadMG, validatePlan, type EditPlan, type PlanItem } from './registry.ts';

export const SYSTEM_PROMPT = `You are a short-form video editor. You receive a transcript with timestamps
and the video length. Return ONLY a JSON edit plan that follows the schema.
Allowed templates:
- keyword_glow {lead, keyword, color}: the single most important word of a sentence
- number_stack {number, title}: only for numbered points or numbers said aloud
- split_wave {heading, text}: when the speaker mentions an app, website or tool
- icon_pop {icons[], layout, label}: questions (use "question") or lists of tools
- paper_card {icon, caption}: at most once per video, for a big idea
Rules: at most one effect every 3 seconds; never the same template twice in a
row; keep all text in the same language and script as the transcript; times in
seconds inside the video length. Output JSON only, no explanation.

SCHEMA
{
  "style": "glow",
  "items": [
    { "template": "<name>", "start": <seconds>, "end": <seconds>, "props": { ... } }
  ]
}

TEMPLATE REFERENCE (props, and what each looks like on screen)
- keyword_glow: props {"lead": string, "keyword": string, "color": "gold"|"pink"|"blue"|"white"}.
  A small lead line (3-7 words said just before the key word) above one huge glowing word at
  chest height. "keyword" must be ONE word (two at most) that the speaker actually says, and it
  should be on screen while it is said. Good length: 1.8-3 seconds.
- number_stack: props {"number": string, "title": string, "color": "gold"|"pink"|"blue"|"white"}.
  A big "#1" slams in beside a 1-4 word title. Use "#1", "#2", "3x", "90%" style numbers.
  Good length: 2-3 seconds.
- split_wave: props {"heading": string, "text": string}. The top half of the screen becomes a
  white app panel with a short heading (2-4 words, e.g. the tool name) and one typed line
  (under 60 characters) describing what the speaker says about it; the speaker shrinks to the
  lower part. Good length: 3-4.5 seconds. Use it at most once every 20 seconds.
- icon_pop: props {"icons": string[], "layout": "row"|"arc", "label": string, "tint": "gold"|"pink"|"blue"|"white"}.
  2-6 glass icons pop in. Icon names, ONLY from: question, bulb, brain, spark, bolt, code, chat,
  play, check, star, heart, money, clock, phone, cross. For a question use three "question"
  icons in a row. "label" is 1-3 words or empty. Good length: 2-2.5 seconds.
- paper_card: props {"icon": string, "caption": string}. A full-screen paper card covering the
  speaker, with one icon from the list above and a caption of 2-6 words. Good length: 2.5-3.5
  seconds. At most once in the whole video.

TIMING
- An item's start is when the matching words begin in the transcript (it may start up to 0.2 s
  earlier). Its end must be at most the video length.
- Leave at least 3 seconds between the start of one item and the start of the next.
- Never two items of the same template one after another.
- Fewer, well-placed effects beat many. Aim for one effect every 4-7 seconds of speech, and
  leave silent stretches empty.

LANGUAGE
- Copy words from the transcript in the same script it uses. If the transcript is in Hindi
  written in Devanagari, write Devanagari; if it is Hinglish in Latin letters, write Latin
  letters. Never translate.

EXAMPLE OUTPUT (for a different video)
{"style":"glow","items":[
 {"template":"keyword_glow","start":0.4,"end":2.6,"props":{"lead":"two years ago we were spending","keyword":"Editing","color":"gold"}},
 {"template":"icon_pop","start":3.6,"end":5.8,"props":{"icons":["question","question","question"],"layout":"row","label":"","tint":"blue"}},
 {"template":"number_stack","start":7.0,"end":9.4,"props":{"number":"#1","title":"Prompt Engineering","color":"gold"}},
 {"template":"split_wave","start":10.5,"end":14.2,"props":{"heading":"ChatGPT","text":"Can you help me find a good book to read?"}},
 {"template":"paper_card","start":18.0,"end":21.0,"props":{"icon":"bulb","caption":"brainstorm what they are"}}
]}`;

export interface PlanUsage {
  provider: typeof MG_CONFIG.planProvider;
  model: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}
export interface PlanResult { plan: EditPlan; fallback: boolean; errors: string[]; usage: PlanUsage }

type Turn = { role: 'user' | 'assistant'; content: string };
export type Complete = (messages: Turn[], usage: PlanUsage) => Promise<string>;

/** Builds the edit plan for a whole video, section by section for videos over 5 minutes. */
export async function makeEditPlan(segments: Segment[], videoLength: number, opts: { language?: string; complete?: Complete; provider?: PlanUsage['provider']; request?: typeof fetch } = {}): Promise<PlanResult> {
  const provider = opts.provider ?? MG_CONFIG.planProvider;
  const usage: PlanUsage = {
    provider, model: provider === 'jev' ? MG_CONFIG.jevModel : provider === 'anthropic' ? MG_CONFIG.claudeModel : MG_CONFIG.openrouterModel,
    calls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
  };
  const fallback = (errors: string[]): PlanResult => ({ plan: captionsPlan(segments, videoLength), fallback: true, errors, usage });
  if (!segments.length) return fallback(['the transcript is empty']);
  if (provider === 'jev' && !opts.complete) {
    try {
      const plan = await jevPlan(segments, videoLength, usage, opts.request);
      if (!plan.items.length) return fallback(['Jev found no highlights']);
      const checked = await validatePlan(plan, videoLength);
      const errors = [...checked.errors, ...await extraChecks(plan, [])];
      return errors.length ? fallback(errors) : { plan, fallback: false, errors: [], usage };
    } catch (error) {
      // Never forward upstream bodies, headers or transcript text to the job log.
      const reason = error instanceof Error && /^Jev (HTTP \d{3}|key missing)$/.test(error.message) ? error.message : 'Jev unavailable';
      return fallback(['the request failed: ' + reason]);
    }
  }
  const complete = opts.complete ?? (provider === 'anthropic' ? completeWithClaude : completeWithOpenRouter);

  const size = MG_CONFIG.planSectionSeconds;
  const sections: { from: number; to: number; segments: Segment[] }[] = [];
  for (let from = 0; from < videoLength; from += size) {
    const to = Math.min(videoLength, from + size);
    const mine = segments.filter((s) => s.start >= from && s.start < to);
    if (mine.length) sections.push({ from, to, segments: mine });
  }

  const items: PlanItem[] = [];
  for (const section of sections) {
    const last = items.at(-1);
    const ask = [
      `Video length: ${videoLength.toFixed(2)} seconds.`,
      opts.language ? `Transcript language: ${opts.language}.` : '',
      sections.length > 1 ? `This is the part from ${section.from.toFixed(1)} s to ${section.to.toFixed(1)} s. Only place items that start in this part.` : '',
      last ? `The previous part ended with a "${last.template}" item starting at ${last.start.toFixed(2)} s. Do not start with "${last.template}", and start at least 3 seconds after it.` : '',
      items.some((i) => i.template === 'paper_card') ? 'paper_card was already used in an earlier part: do not use it again.' : '',
      '',
      'Transcript:',
      ...section.segments.map((s) => `[${s.start.toFixed(2)}-${s.end.toFixed(2)}] ${s.text}`),
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');

    const messages: Turn[] = [{ role: 'user', content: ask }];
    let attempt = await tryPlan(messages, videoLength, usage, complete, items);
    if (!attempt.ok) {
      // One retry, with the problems listed.
      messages.push({ role: 'assistant', content: attempt.raw || '(no reply)' });
      messages.push({ role: 'user', content: `That plan has these problems:\n- ${attempt.errors.join('\n- ')}\nReturn the corrected JSON plan only.` });
      attempt = await tryPlan(messages, videoLength, usage, complete, items);
    }
    if (!attempt.ok) return fallback(attempt.errors);
    items.push(...attempt.plan.items);
  }
  return { plan: { style: 'glow', items }, fallback: false, errors: [], usage };
}

async function tryPlan(messages: Turn[], videoLength: number, usage: PlanUsage, complete: Complete, before: PlanItem[]) {
  let raw = '';
  try {
    raw = await complete(messages, usage);
  } catch (e) {
    return { ok: false as const, raw, errors: [`the request failed: ${(e as Error).message}`], plan: { items: [] } };
  }
  const parsed = parseJson(raw);
  if (!parsed) return { ok: false as const, raw, errors: ['the reply was not valid JSON'], plan: { items: [] } };
  const plan = parsed as EditPlan;
  const result = await validatePlan(plan, videoLength);
  const errors = [...result.errors, ...(await extraChecks(plan, before))];
  return errors.length ? { ok: false as const, raw, errors, plan: result.plan } : { ok: true as const, raw, errors, plan: { ...result.plan, style: 'glow' } };
}

/** Rules MG.validate doesn't cover. */
async function extraChecks(plan: EditPlan, before: PlanItem[]) {
  const errors: string[] = [];
  if (plan.style !== 'glow') errors.push('"style" must be "glow"');
  const icons = new Set((await loadMG() as unknown as { ICONS: string[] }).ICONS);
  const items = Array.isArray(plan.items) ? plan.items : [];
  if ([...before, ...items].filter((i) => i.template === 'paper_card').length > 1) errors.push('paper_card is used more than once');
  for (const [i, it] of items.entries()) {
    const p = (it.props ?? {}) as Record<string, unknown>;
    const need = { keyword_glow: ['keyword'], number_stack: ['number', 'title'], split_wave: ['heading', 'text'], icon_pop: ['icons'], paper_card: ['caption'] }[it.template] ?? [];
    for (const k of need) if (p[k] == null || p[k] === '') errors.push(`item ${i} (${it.template}): "${k}" is missing`);
    const names = [...(Array.isArray(p.icons) ? p.icons : []), ...(p.icon ? [p.icon] : [])];
    for (const n of names) if (!icons.has(String(n))) errors.push(`item ${i} (${it.template}): unknown icon "${n}"`);
  }
  const prev = before.at(-1);
  const first = [...items].sort((a, b) => a.start - b.start)[0];
  if (prev && first && first.template === prev.template) errors.push(`item 0: same template as the end of the previous part`);
  if (prev && first && first.start - prev.start < 2.5) errors.push(`item 0: starts less than 3 seconds after the previous part's last item (${prev.start.toFixed(2)} s)`);
  return errors;
}

/** The JSON object in a reply, even when wrapped in a code fence or a sentence. */
export function parseJson(text: string): unknown {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s < 0 || e <= s) return null;
  try {
    return JSON.parse(text.slice(s, e + 1));
  } catch {
    return null;
  }
}

/** The fallback: one caption per transcript segment, nothing else. */
export function captionsPlan(segments: Segment[], videoLength: number): EditPlan {
  return {
    style: 'captions',
    items: segments
      .map((s) => ({ template: 'caption_line', start: Math.max(0, s.start), end: Math.min(videoLength, s.end), props: { text: s.text } }))
      .filter((i) => i.end > i.start && i.props.text),
  };
}

// ---- providers ----

let claude: Anthropic | null = null;

/** Claude, with the system prompt cached. */
const completeWithClaude: Complete = async (messages, usage) => {
  claude ??= new Anthropic();
  const response = await claude.messages.create({
    model: MG_CONFIG.claudeModel,
    max_tokens: 8000,
    output_config: { effort: 'low' },
    system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    messages,
  });
  usage.calls++;
  usage.inputTokens += response.usage.input_tokens;
  usage.outputTokens += response.usage.output_tokens;
  usage.cacheReadTokens += response.usage.cache_read_input_tokens ?? 0;
  usage.cacheWriteTokens += response.usage.cache_creation_input_tokens ?? 0;
  if (response.stop_reason === 'refusal') throw new Error('the model declined this request');
  return response.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
};

/** Any OpenRouter model (for testing with free models). */
const completeWithOpenRouter: Complete = async (messages, usage) => {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY is not set');
  for (let attempt = 0; ; attempt++) {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'Reelthetic' },
      body: JSON.stringify({
        model: usage.model,
        temperature: 0.2,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
      }),
      signal: AbortSignal.timeout(240_000),
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      // Free models are often busy upstream for a minute or so.
      await new Promise((r) => setTimeout(r, 5000 * 2 ** attempt));
      continue;
    }
    if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = await res.json() as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
      error?: { message?: string };
    };
    if (data.error) throw new Error(`OpenRouter: ${data.error.message}`);
    usage.calls++;
    usage.inputTokens += data.usage?.prompt_tokens ?? 0;
    usage.outputTokens += data.usage?.completion_tokens ?? 0;
    usage.cacheReadTokens += data.usage?.prompt_tokens_details?.cached_tokens ?? 0;
    return data.choices?.[0]?.message?.content ?? '';
  }
};
