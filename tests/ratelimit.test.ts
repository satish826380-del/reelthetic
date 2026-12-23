import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpError } from '../server/auth.ts';
import { readBytes, readJson } from '../server/body.ts';
import { clientIp, limit, limitHere } from '../server/ratelimit.ts';
import { readLogin } from '../server/signin.ts';

// No database in tests: the shared count must fall back to memory instead of failing.
process.env.DATABASE_URL = '';
const from = (headers: Record<string, string>) => clientIp(new Request('http://x/', { headers }));

test('the limit stops the next use, says when to try again, and keys are separate', () => {
  for (let i = 0; i < 3; i++) limitHere('a', 3, 600);
  assert.throws(() => limitHere('a', 3, 600), (e: HttpError) => e.status === 429 && e.retryAfter! > 590 && /10 minutes/.test(e.message));
  limitHere('b', 3, 600);
});

test('a finished window starts again', async () => {
  limitHere('short', 1, 0.02);
  assert.throws(() => limitHere('short', 1, 0.02));
  await new Promise((r) => setTimeout(r, 40));
  limitHere('short', 1, 0.02);
});

test('without a database the shared limit still counts', async (t) => {
  t.mock.method(console, 'warn', () => {});
  await limit('shared', 2, 60);
  await limit('shared', 2, 60);
  await assert.rejects(limit('shared', 2, 60), { status: 429 });
});

test('the caller address comes from Vercel first and ignores what the caller added', () => {
  assert.equal(from({ 'x-vercel-forwarded-for': '203.0.113.7', 'x-forwarded-for': '1.1.1.1' }), '203.0.113.7');
  assert.equal(from({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }), '203.0.113.7');
  assert.equal(from({ 'x-real-ip': '::ffff:203.0.113.7' }), '203.0.113.7');
  assert.equal(from({}), 'local');
});

test('one IPv6 connection counts once, whatever address it picks', () => {
  const a = from({ 'x-real-ip': '2001:db8:1:2:aaaa:bbbb:cccc:dddd' });
  assert.equal(a, from({ 'x-real-ip': '2001:0db8:0001:0002::1' }));
  assert.notEqual(a, from({ 'x-real-ip': '2001:db8:1:3::1' }));
  assert.equal(from({ 'x-real-ip': '2001:db8::1' }), '2001:db8:0:0::/64');
});

test('a body over the cap is refused even without a Content-Length', async () => {
  const body = new ReadableStream({
    pull(c) {
      c.enqueue(new Uint8Array(1000));
    },
  });
  const request = new Request('http://x/', { method: 'POST', body, duplex: 'half' } as RequestInit);
  await assert.rejects(readBytes(request, 5000), { status: 413 });
  assert.deepEqual(await readJson(new Request('http://x/', { method: 'POST', body: '{"a":1}' })), { a: 1 });
  assert.deepEqual(await readJson(new Request('http://x/', { method: 'POST', body: 'not json' })), {});
});

test('sign-in input is checked and the email is tidied', () => {
  assert.deepEqual(readLogin({ email: ' Me@Example.com ', password: 'x' }), { email: 'me@example.com', password: 'x' });
  for (const bad of [{}, { email: 'nope', password: 'x' }, { email: 'a@b.c' }, { email: { $ne: 1 }, password: 'x' }]) assert.throws(() => readLogin(bad), { status: 400 });
});
