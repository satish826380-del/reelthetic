import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildSoundPack } from '../server/soundPack.ts';
import { SOUND_PACK } from '../src/lib/site.ts';

test('the sound pack people download holds the sounds in public/sfx', async () => {
  const [saved, fresh] = await Promise.all([readFile(`public/${SOUND_PACK}`), buildSoundPack()]);
  assert.ok(saved.equals(fresh), 'Out of date: run npm run import:sfx, or writeSoundPack()');
});
