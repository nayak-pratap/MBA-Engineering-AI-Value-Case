import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildHtml } from '../build.js';

const built = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('index.html is up to date with the sources (run npm run build)', () => {
  assert.equal(built, buildHtml());
});

test('index.html is self-contained so it works when opened from disk', () => {
  assert.ok(!/<script[^>]*\ssrc=/i.test(built), 'no external script');
  assert.ok(!/type="module"/i.test(built), 'no module script');
  assert.ok(!/<link[^>]*rel="stylesheet"/i.test(built), 'no external stylesheet');
  assert.ok(!/^\s*(import|export)\s/m.test(built), 'no import/export left');
  assert.ok(!/fetch\(/.test(built), 'no network fetch');
});

test('index.html contains the example data and the illustrative flag', () => {
  assert.match(built, /Engineering knowledge search assistant/);
  assert.match(built, /Illustrative data/);
});
