import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { similar, STYLE_PAGES } from '../src/data/stylePages.ts';

test('every style has its own page, with words that fit in search results', () => {
  for (const key of ['slug', 'title', 'description', 'start'] as const) assert.equal(new Set(STYLE_PAGES.map((s) => s[key])).size, STYLE_PAGES.length, `two styles share a ${key}`);
  for (const s of STYLE_PAGES) {
    assert.match(s.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(`${s.title} · Reelthetic`.length <= 65, `${s.slug}: title too long`);
    assert.ok(s.description.length >= 110 && s.description.length <= 165, `${s.slug}: description is ${s.description.length}`);
    assert.ok(existsSync(`public${s.video}`) && existsSync(`public${s.poster}`), `${s.slug}: no example`);
    assert.equal(!!s.topic, !!s.fromScript, `${s.slug}: a film needs a topic, an edit doesn't`);
    assert.equal(similar(s).length, 3);
  }
});
