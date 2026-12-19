import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeEditPlan } from '../server/mg/editPlan.ts';

process.env.TYPESAFE_API_KEY = 'synthetic-key';
const lines = [
  { start: 0, end: 3, text: 'Save 50% today' },
  { start: 1, end: 2, text: 'too close' },
  { start: 4, end: 7, text: 'खास बात' },
];

test('Jev chooses only offered words and effects, keeping transcript timing and language', async () => {
  const result = await makeEditPlan(lines, 6, {
    provider: 'jev',
    request: async (url, init) => {
      assert.equal(url, 'https://api.typesafe.ai/v1/systemone');
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer synthetic-key');
      const body = JSON.parse(String(init?.body));
      assert.equal(body.questions.focus2.criteria.w1, 'बात');
      assert.equal(body.questions.effect2.criteria.number_stack, undefined);
      return Response.json({
        answers: {
          effect0: { choice: 'number_stack' }, focus0: { choice: 'w1' },
          effect2: { choice: 'keyword_glow' }, focus2: { choice: 'w1' },
        },
        usage: { input_tokens: 230, output_tokens: 42 },
      });
    },
  });
  assert.equal(result.fallback, false);
  assert.equal(result.usage.calls, 1);
  assert.equal(result.usage.inputTokens, 230);
  assert.deepEqual(result.plan.items.map((i) => [i.start, i.end]), [[0, 3], [4, 6]]);
  assert.equal(result.plan.items[0].props?.number, '50%');
  assert.equal(result.plan.items[1].props?.keyword, 'बात');
});

test('Jev errors and unexpected choices fall back without exposing service details', async () => {
  for (const response of [new Response('synthetic-key', { status: 401 }), Response.json({ answers: { effect0: { choice: 'constructor' } } })]) {
    const result = await makeEditPlan(lines, 7, { provider: 'jev', request: async () => response });
    assert.equal(result.plan.style, 'captions');
    assert.equal(result.fallback, true);
    assert.equal(result.usage.calls, 1);
    assert.doesNotMatch(JSON.stringify(result), /synthetic-key/);
  }
});
