import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINE_LINK_S, engineToken, networkCode, networkCodeOk, readEngineToken } from '../server/engines.ts';

process.env.OAUTH_SECRET = 'test-secret';
const edit = '11111111-2222-4333-8444-555555555555';
const at = 1_800_000_000;

test('an engine link opens its own edit until it runs out', () => {
  const t = engineToken(edit, at);
  assert.equal(readEngineToken(t, at + ENGINE_LINK_S), edit);
  assert.equal(readEngineToken(t, at + ENGINE_LINK_S + 1), null);
});

test('a changed engine link opens nothing', () => {
  const [id, end, mac] = engineToken(edit, at).split('.');
  assert.equal(readEngineToken(`${id.replace('1', '2')}.${end}.${mac}`, at), null);
  assert.equal(readEngineToken(`${id}.${Number(end) + 9999}.${mac}`, at), null);
  assert.equal(readEngineToken('check', at), null);
});

test('the network code lasts into the next day and no longer', () => {
  const code = networkCode(at);
  assert.equal(networkCodeOk(`${code}\n`, at + 86_400), true);
  assert.equal(networkCodeOk(code, at + 2 * 86_400), false);
  assert.equal(networkCodeOk('wrong', at), false);
  assert.equal(networkCodeOk(undefined, at), false);
});
