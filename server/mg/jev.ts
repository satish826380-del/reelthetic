import type { Segment } from './audio.ts';
import type { PlanUsage } from './editPlan.ts';
import type { EditPlan, PlanItem } from './registry.ts';

type Question = { type: 'choice'; instructions: string; criteria: Record<string, string> };
type Reply = {
  answers?: Record<string, { choice?: string }>;
  usage?: { input_tokens?: number; output_tokens?: number };
};

const number = /\p{N}/u;
const color = 'gold';

/** Only offer words and numbers that are actually in the line, in the original script. */
function options(line: string[], index: number) {
  const criteria: Record<string, string> = {
    keyword_glow: 'Emphasize one important word',
    icon_pop: 'A direct question for the viewer',
    split_wave: 'A named app, website or tool',
    paper_card: 'A short, memorable takeaway',
    skip: 'Filler or incomplete phrase without a clear point',
  };
  if (line.some((word) => number.test(word))) criteria.number_stack = 'A number or percentage is the main point';
  const questions: Record<string, Question> = {
    ['effect' + index]: { type: 'choice', instructions: 'Choose the best video graphic for line ' + index, criteria },
  };
  if (line.length > 1) {
    questions['focus' + index] = {
      type: 'choice', instructions: 'Which word in line ' + index + ' is the most meaningful keyword or tool name?',
      criteria: Object.fromEntries(line.map((word, i) => ['w' + i, word])),
    };
  }
  return questions;
}

function propsFor(template: string, words: string[], i: number) {
  const keyword = words[i];
  const phrase = (size: number) => words.slice(Math.max(0, Math.min(i - 2, words.length - size))).slice(0, size).join(' ');
  switch (template) {
    case 'number_stack': return { number: words.find((w) => number.test(w)), title: words.filter((w) => !number.test(w)).slice(0, 4).join(' ') || keyword, color };
    case 'split_wave': return { heading: keyword, text: phrase(8).slice(0, 60) };
    case 'icon_pop': return { icons: ['question', 'question', 'question'], layout: 'row', label: '', tint: 'blue' };
    case 'paper_card': return { icon: 'bulb', caption: phrase(6) };
    default: return { lead: words.slice(Math.max(0, i - 5), i).join(' '), keyword, color };
  }
}

/** Jev chooses from a closed set. Build the plan locally, including every timestamp. */
export async function jevPlan(segments: Segment[], duration: number, usage: PlanUsage, request = fetch): Promise<EditPlan> {
  const key = process.env.TYPESAFE_API_KEY;
  if (!key) throw new Error('Jev key missing');
  const lines = segments.filter((s) => s.text.trim() && s.start >= 0 && s.start < duration && s.end > s.start)
    .sort((a, b) => a.start - b.start);
  const items: PlanItem[] = [];
  let lastPanel = -Infinity;
  let usedCard = false;
  for (let offset = 0; offset < lines.length; offset += 8) {
    const batch = lines.slice(offset, offset + 8);
    const questions: Record<string, Question> = {};
    const tokens = batch.map((s, i) => {
      const words = s.text.trim().split(/\s+/).slice(0, 20);
      Object.assign(questions, options(words, i));
      return words;
    });
    const state = tokens.map((words, i) => 'Line ' + i + ': ' + words.join(' ')).join('\n');
    usage.calls++;
    const res = await request('https://api.typesafe.ai/v1/systemone', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: usage.model, state, questions }),
    });
    if (!res.ok) throw new Error('Jev HTTP ' + res.status);
    const data: Reply = await res.json();
    usage.inputTokens += data.usage?.input_tokens ?? 0;
    usage.outputTokens += data.usage?.output_tokens ?? 0;
    const choice = (name: string) => {
      const value = data.answers?.[name]?.choice;
      if (!value || !Object.hasOwn(questions[name].criteria, value)) throw new Error('Invalid Jev choice');
      return value;
    };
    batch.forEach(({ start, end }, i) => {
      const previous = items.at(-1);
      if (previous && start - previous.start < 3) return;
      const template = choice('effect' + i);
      if (template === 'skip' || template === previous?.template) return;
      if (template === 'paper_card' && usedCard) return;
      if (template === 'split_wave' && start - lastPanel < 20) return;
      const words = tokens[i];
      const focus = words.length === 1 ? 0 : Number(choice('focus' + i).slice(1));
      if (template === 'paper_card') usedCard = true;
      if (template === 'split_wave') lastPanel = start;
      items.push({ template, start, end: Math.min(duration, start + 3, Math.max(start + 1.6, end)), props: propsFor(template, words, focus) });
    });
  }
  return { style: 'glow', items };
}
