import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planHasEveryStyle } from '../server/credits.ts';

test('Creator and Pro include every style; Free and unknown plans do not', () => {
  assert.equal(planHasEveryStyle('creator'), true);
  assert.equal(planHasEveryStyle('pro'), true);
  assert.equal(planHasEveryStyle('free'), false);
  assert.equal(planHasEveryStyle('something-else'), false);
  assert.equal(planHasEveryStyle(undefined), false);
});
