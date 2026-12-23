import assert from 'node:assert/strict';
import { test } from 'node:test';
import { madeWithPassword } from '../server/auth.ts';
import { safeNext } from '../src/lib/next.ts';

const token = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;

test('a session made with a password is told apart from a Google one', () => {
  assert.equal(madeWithPassword(token({ amr: [{ method: 'password', timestamp: 1 }] })), true);
  assert.equal(madeWithPassword(token({ amr: ['password'] })), true);
  assert.equal(madeWithPassword(token({ amr: [{ method: 'oauth', timestamp: 1 }] })), false);
  // What can't be read counts as the less trusted kind.
  assert.equal(madeWithPassword('nonsense'), true);
});

test('sign-in only goes on to the consent page of this site', () => {
  assert.equal(safeNext('/oauth/authorize?client_id=x'), '/oauth/authorize?client_id=x');
  for (const bad of ['https://evil.example/oauth/authorize?x', '//evil.example', '/oauth/../app', '/app', 'javascript:alert(1)', '', null, undefined]) assert.equal(safeNext(bad), null);
});
