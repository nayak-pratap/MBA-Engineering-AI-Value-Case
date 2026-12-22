import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { formatMoney, formatPct, formatNum, formatYears } from '../src/format.js';
import { summaryText, toCsv } from '../src/export.js';
import { summarize } from '../src/engine.js';

const example = () => JSON.parse(fs.readFileSync(new URL('../data/example-cases.json', import.meta.url), 'utf8')).cases[0];

test('rupee formatting uses Indian grouping and lakh / crore', () => {
  assert.equal(formatMoney(2733621, 'INR'), '₹27,33,621');
  assert.equal(formatMoney(2733621, 'INR', { compact: true }), '₹27.3 lakh');
  assert.equal(formatMoney(16491280, 'INR', { compact: true }), '₹1.65 crore');
  assert.equal(formatMoney(-1559431, 'INR', { compact: true }), '−₹15.6 lakh');
  assert.equal(formatMoney(98765, 'INR', { compact: true }), '₹98,765');
  assert.equal(formatMoney(0.2, 'INR'), '₹0');
  assert.equal(formatMoney(-0.2, 'INR'), '₹0');
});

test('other currencies use western grouping', () => {
  assert.equal(formatMoney(2733621, 'USD'), '$2,733,621');
  assert.equal(formatMoney(2733621, 'USD', { compact: true }), '$2.73M');
  assert.equal(formatMoney(-12500, 'EUR', { compact: true }), '−€12.5K');
});

test('non-finite values show a dash', () => {
  assert.equal(formatMoney(NaN), '—');
  assert.equal(formatPct(undefined), '—');
  assert.equal(formatNum(Infinity), '—');
});

test('percent, number and years', () => {
  assert.equal(formatPct(0.618, 1), '61.8%');
  assert.equal(formatNum(2.4764, 2), '2.48');
  assert.equal(formatNum(1.5, 2), '1.5');
  assert.equal(formatNum(2376, 0), '2376');
  assert.equal(formatYears(null), 'not within 3 years');
  assert.equal(formatYears(1.615), '1.6 years');
});

test('summary text carries the headline numbers and the illustrative notice', () => {
  const c = example(); c.illustrative = true;
  const t = summaryText(c, summarize(c));
  assert.match(t, /Illustrative data/);
  assert.match(t, /Base NPV: ₹27\.3 lakh/);
  assert.match(t, /Stress floor: −₹59\.0 lakh/);
  assert.match(t, /Upside: ₹1\.65 crore/);
  assert.match(t, /Realization factor/);
  assert.match(t, /not counted in the money figures/);
});

test('summary text for a blocked case lists what is missing', () => {
  const c = example(); delete c.inputs.r;
  const t = summaryText(c, summarize(c));
  assert.match(t, /No result yet/);
  assert.match(t, /realization factor/i);
});

test('csv has inputs, cash flows, scenarios and sensitivity', () => {
  const c = example();
  const csv = toCsv(c, summarize(c));
  assert.match(csv, /^case,/);
  assert.match(csv, /year,released_hours/);
  assert.match(csv, /stress_floor,-5899783/);
  assert.match(csv, /sensitivity_input/);
  assert.match(csv, /"Illustrative|Illustrative team roster/);
});
