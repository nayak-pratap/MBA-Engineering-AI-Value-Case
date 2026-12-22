import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, validateCase, breakEven, tornado, summarize, INPUT_KEYS } from '../src/engine.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = () => structuredClone(JSON.parse(fs.readFileSync(path.join(root, 'data/example-cases.json'), 'utf8')).cases[0]);
const close = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

// Independent hand calculation of the section 5 worked example in the design brief.
const ORACLE = {
  hours: [2376, 4356, 5544],
  fte: [1.35, 2.4764, 3.15],
  value: [1782000, 3267000, 4158000],
  cashFlow: [-2500000, 982000, 2467000, 3358000],
  npv: -2500000 + 982000 / 1.12 + 2467000 / 1.12 ** 2 + 3358000 / 1.12 ** 3,
};

test('worked example matches the hand calculation', () => {
  const r = evaluate(load());
  assert.equal(r.blocked, false);
  assert.equal(r.s, 9);
  for (let y = 1; y <= 3; y++) {
    close(r.years[y].hours, ORACLE.hours[y - 1], 1e-6);
    close(r.years[y].value, ORACLE.value[y - 1], 1e-6);
    close(r.years[y].cashFlow, ORACLE.cashFlow[y], 1e-6);
  }
  close(r.years[1].fte, 1.35, 0.005);
  close(r.years[2].fte, 2.48, 0.005);
  close(r.years[3].fte, 3.15, 0.005);
  close(r.npv, ORACLE.npv, 0.01);
  close(r.npv, 2733621, 1);
});

test('payback is interpolated within the year it turns positive', () => {
  const r = evaluate(load());
  // after year 1 cumulative is -1,518,000; year 2 cash flow is 2,467,000
  close(r.payback, 1 + 1518000 / 2467000, 1e-9);
});

test('realization factor 0.2 turns the example negative', () => {
  const c = load();
  c.inputs.r.value = 0.2;
  const r = evaluate(c);
  const expected = -2500000 + (1782000 * 0.4 - 800000) / 1.12 + (3267000 * 0.4 - 800000) / 1.12 ** 2 + (4158000 * 0.4 - 800000) / 1.12 ** 3;
  close(r.npv, expected, 0.01);
  assert.ok(r.npv < 0);
  close(r.npv, -1559431, 2);
});

test('missing realization factor blocks the result', () => {
  const c = load();
  delete c.inputs.r;
  const r = evaluate(c);
  assert.equal(r.blocked, true);
  assert.ok(r.errors.some((e) => e.code === 'R_REQUIRED'));
  assert.equal(summarize(c).blocked, true);
});

test('realization factor must be assumed and above zero', () => {
  const c = load();
  c.inputs.r = { tag: 'measured', value: 0.5, source: 'x', date: '2026-01-01', n: 3 };
  assert.ok(validateCase(c).errors.some((e) => e.code === 'R_MUST_BE_ASSUMED'));
  const d = load();
  d.inputs.r.value = 0; d.inputs.r.low = 0;
  assert.ok(validateCase(d).errors.some((e) => e.code === 'R_ZERO'));
});

test('measured inputs need source, date and n', () => {
  for (const [field, code] of [['source', 'MEASURED_NEEDS_SOURCE'], ['date', 'MEASURED_NEEDS_DATE'], ['n', 'MEASURED_NEEDS_N']]) {
    const c = load();
    delete c.inputs.N[field];
    assert.ok(validateCase(c).errors.some((e) => e.code === code), code);
  }
  const c = load();
  c.inputs.N.date = '1 Jan 2026';
  assert.ok(validateCase(c).errors.some((e) => e.code === 'MEASURED_NEEDS_DATE'));
});

test('assumed inputs need rationale and an ordered range', () => {
  let c = load(); delete c.inputs.C.rationale;
  assert.ok(validateCase(c).errors.some((e) => e.code === 'ASSUMED_NEEDS_RATIONALE'));
  c = load(); delete c.inputs.C.low;
  assert.ok(validateCase(c).errors.some((e) => e.code === 'ASSUMED_NEEDS_RANGE'));
  c = load(); c.inputs.C.low = 1600;
  assert.ok(validateCase(c).errors.some((e) => e.code === 'RANGE_ORDER'));
  c = load(); c.inputs.a1.high = 1.2;
  assert.ok(validateCase(c).errors.some((e) => e.code === 'OUT_OF_BOUNDS'));
});

test('every input in the example carries a valid tag', () => {
  const c = load();
  assert.equal(validateCase(c).ok, true);
  for (const k of INPUT_KEYS) assert.ok(['measured', 'assumed'].includes(c.inputs[k].tag), k);
});

test('strategic benefits never change the money result', () => {
  const a = evaluate(load());
  const c = load();
  c.strategic.push({ text: 'Better onboarding', rating: 'high' }, { text: 'Brand value', rating: 'high' });
  const b = evaluate(c);
  assert.equal(b.npv, a.npv);
  assert.deepEqual(summarize(c).strategic.length, 3);
});

test('zero or negative net saving gives zero time benefit', () => {
  const c = load();
  c.inputs.t1.value = 15; c.inputs.t1.high = 15;
  c.inputs.v.value = 6; // 15 + 6 > 20
  const r = evaluate(c);
  assert.equal(r.s, 0);
  for (let y = 1; y <= 3; y++) assert.equal(r.years[y].value, 0);
  assert.ok(r.npv < 0);
  assert.equal(r.payback, null);
  assert.equal(breakEven(c).m, null);
});

test('NPV does not decrease as adoption or realization rises', () => {
  const c = load();
  let prev = -Infinity;
  for (const x of [0, 0.1, 0.2, 0.4, 0.6, 0.8, 1]) {
    const npv = evaluate(c, { overrides: { a1: x, a2: x, a3: x } }).npv;
    assert.ok(npv >= prev, `adoption ${x}`);
    prev = npv;
  }
  prev = -Infinity;
  for (const x of [0.05, 0.2, 0.4, 0.6, 0.8, 1]) {
    const npv = evaluate(c, { overrides: { r: x } }).npv;
    assert.ok(npv >= prev, `realization ${x}`);
    prev = npv;
  }
});

test('break-even multiplier gives NPV of zero', () => {
  const c = load();
  const be = breakEven(c);
  assert.ok(be.m > 0 && be.feasible);
  const o = { a1: c.inputs.a1.value * be.m, a2: c.inputs.a2.value * be.m, a3: c.inputs.a3.value * be.m };
  close(evaluate(c, { overrides: o }).npv, 0, 0.01);
  close(be.m, 0.6179471, 1e-6);
});

test('break-even reports when the required adoption is above 100%', () => {
  const c = load();
  c.inputs.I.value = 40000000; c.inputs.I.high = 40000000;
  const be = breakEven(c);
  assert.equal(be.feasible, false);
});

test('floor <= base <= upside', () => {
  const s = summarize(load());
  assert.ok(s.floor.npv <= s.base.npv && s.base.npv <= s.upside.npv);
  assert.ok(s.robustShare >= 0 && s.robustShare <= 1);
  close(s.robustShare + s.assumedShare, 1, 1e-12);
});

test('measured inputs are identical in every scenario', () => {
  const c = load();
  c.inputs.N.low = 1; c.inputs.N.high = 999; // ignored for measured inputs
  const f = evaluate(c, { scenario: 'floor' });
  const u = evaluate(c, { scenario: 'upside' });
  // floor and upside year 1 hours differ only through assumed inputs; N unchanged
  assert.ok(u.years[1].hours > f.years[1].hours);
  const withoutRange = evaluate(load(), { scenario: 'floor' });
  assert.equal(f.npv, withoutRange.npv);
});

test('tornado lists only assumed inputs and ranks realization first in the example', () => {
  const t = tornado(load());
  const keys = t.rows.map((r) => r.key);
  for (const k of ['N', 'Q', 'D', 't0']) assert.ok(!keys.includes(k), k);
  assert.equal(keys[0], 'r');
  for (let i = 1; i < t.rows.length; i++) assert.ok(t.rows[i - 1].swing >= t.rows[i].swing);
});

test('other benefits: measured counts in the floor, assumed does not', () => {
  const c = load();
  c.otherBenefits = [
    { name: 'Avoided rework', tag: 'measured', annual: [100000, 100000, 100000], source: 's', date: '2026-01-01', n: 5 },
    { name: 'Avoided delay', tag: 'assumed', annual: [50000, 50000, 50000], rationale: 'guess' },
  ];
  assert.equal(validateCase(c).ok, true);
  const base = evaluate(c, { scenario: 'base' });
  const floor = evaluate(c, { scenario: 'floor' });
  close(base.years[1].valueOther, 150000, 1e-6);
  close(floor.years[1].valueOther, 100000, 1e-6);
});

test('engine is deterministic', () => {
  const a = JSON.stringify(summarize(load()));
  const b = JSON.stringify(summarize(load()));
  assert.equal(a, b);
});

test('example data is labeled illustrative', () => {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'data/example-cases.json'), 'utf8'));
  assert.equal(data.illustrative, true);
  assert.ok(data.notice.length > 0);
});

test('no employer, product or customer names in the repository', () => {
  // Built from fragments so this file does not contain the words itself.
  const banned = ['kenna' + 'metal', 'wi' + 'dia'];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules' || e.name === '.git') return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
  for (const f of walk(root)) {
    const text = fs.readFileSync(f, 'utf8').toLowerCase();
    for (const b of banned) assert.ok(!text.includes(b), `${f} contains a banned name`);
  }
});
