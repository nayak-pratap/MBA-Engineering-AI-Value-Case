// Engineering AI Value Case: calculation engine (v1).
// Pure functions, no DOM, no network, no randomness.
// Method and conventions: see docs/METHOD.md.

export const HORIZON = 3;

export const INPUT_KEYS = ['N', 'C', 'Q', 'D', 't0', 't1', 'v', 'a1', 'a2', 'a3', 'r', 'I', 'R', 'k'];

// +1: a higher value is favourable to NPV. -1: a higher value is unfavourable.
export const DIRECTION = {
  N: 1, C: 1, Q: 1, D: 1, t0: 1, t1: -1, v: -1,
  a1: 1, a2: 1, a3: 1, r: 1, I: -1, R: -1, k: -1,
};

export const LABELS = {
  N: 'Engineers affected',
  C: 'Loaded cost per hour',
  Q: 'Tasks per engineer per working day',
  D: 'Working days per year',
  t0: 'Baseline time per task (min)',
  t1: 'AI-assisted time per task (min)',
  v: 'Verification time per task (min)',
  a1: 'Adoption, year 1',
  a2: 'Adoption, year 2',
  a3: 'Adoption, year 3',
  r: 'Realization factor',
  I: 'One-time cost',
  R: 'Annual run cost',
  k: 'Discount rate',
};

// Allowed [min, max] for any value of the input (base, low and high).
const BOUNDS = {
  N: [0, Infinity], C: [0, Infinity], Q: [0, Infinity], D: [0, 366],
  t0: [0, Infinity], t1: [0, Infinity], v: [0, Infinity],
  a1: [0, 1], a2: [0, 1], a3: [0, 1],
  r: [0, 1], I: [0, Infinity], R: [0, Infinity], k: [0, 1],
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const isText = (x) => typeof x === 'string' && x.trim().length > 0;

function err(errors, key, code, message) {
  errors.push({ key, code, message });
}

function checkEvidence(errors, key, item) {
  if (item.tag === 'measured') {
    if (!isText(item.source)) err(errors, key, 'MEASURED_NEEDS_SOURCE', `${key}: a measured value needs a source`);
    if (!isText(item.date) || !DATE_RE.test(item.date)) err(errors, key, 'MEASURED_NEEDS_DATE', `${key}: a measured value needs a date (YYYY-MM-DD)`);
    if (!Number.isInteger(item.n) || item.n < 1) err(errors, key, 'MEASURED_NEEDS_N', `${key}: a measured value needs a sample size n >= 1`);
  } else if (item.tag === 'assumed') {
    if (!isText(item.rationale)) err(errors, key, 'ASSUMED_NEEDS_RATIONALE', `${key}: an assumed value needs a rationale`);
  } else {
    err(errors, key, 'BAD_TAG', `${key}: tag must be "measured" or "assumed"`);
  }
}

export function validateCase(c) {
  const errors = [];
  if (!c || typeof c !== 'object' || !c.inputs || typeof c.inputs !== 'object') {
    err(errors, null, 'NO_INPUTS', 'case has no inputs');
    return { ok: false, errors };
  }

  for (const key of INPUT_KEYS) {
    const item = c.inputs[key];
    if (item === undefined || item === null) {
      if (key === 'r') {
        err(errors, 'r', 'R_REQUIRED', 'The realization factor must be entered. It has no default.');
      } else {
        err(errors, key, 'MISSING_INPUT', `${key}: input is missing`);
      }
      continue;
    }
    if (!isNum(item.value)) {
      err(errors, key, 'BAD_VALUE', `${key}: value must be a number`);
      continue;
    }
    const [lo, hi] = BOUNDS[key];
    const inBounds = (x) => x >= lo && x <= hi;
    if (!inBounds(item.value)) err(errors, key, 'OUT_OF_BOUNDS', `${key}: value ${item.value} is outside [${lo}, ${hi}]`);
    if (key === 'r' && item.tag !== 'assumed') err(errors, 'r', 'R_MUST_BE_ASSUMED', 'The realization factor must be tagged assumed');
    if (key === 'r' && item.value === 0) err(errors, 'r', 'R_ZERO', 'The realization factor must be greater than 0');
    checkEvidence(errors, key, item);
    if (item.tag === 'assumed') {
      if (!isNum(item.low) || !isNum(item.high)) {
        err(errors, key, 'ASSUMED_NEEDS_RANGE', `${key}: an assumed value needs low and high`);
      } else {
        if (!(item.low <= item.value && item.value <= item.high)) err(errors, key, 'RANGE_ORDER', `${key}: need low <= value <= high`);
        if (!inBounds(item.low) || !inBounds(item.high)) err(errors, key, 'OUT_OF_BOUNDS', `${key}: low/high outside [${lo}, ${hi}]`);
      }
    }
  }

  for (const [i, b] of (c.otherBenefits || []).entries()) {
    const key = `otherBenefits[${i}]`;
    if (!isText(b.name)) err(errors, key, 'BAD_NAME', `${key}: needs a name`);
    if (!Array.isArray(b.annual) || b.annual.length !== HORIZON || !b.annual.every((x) => isNum(x) && x >= 0)) {
      err(errors, key, 'BAD_ANNUAL', `${key}: annual must be ${HORIZON} non-negative numbers`);
    }
    checkEvidence(errors, key, b);
  }

  for (const [i, s] of (c.strategic || []).entries()) {
    const key = `strategic[${i}]`;
    if (!isText(s.text)) err(errors, key, 'BAD_TEXT', `${key}: needs text`);
    if (!['high', 'medium', 'low'].includes(s.rating)) err(errors, key, 'BAD_RATING', `${key}: rating must be high, medium or low`);
  }

  return { ok: errors.length === 0, errors };
}

function pickValue(item, key, scenario) {
  if (item.tag !== 'assumed' || scenario === 'base') return item.value;
  const favourableIsHigh = DIRECTION[key] > 0;
  if (scenario === 'floor') return favourableIsHigh ? item.low : item.high;
  if (scenario === 'upside') return favourableIsHigh ? item.high : item.low;
  throw new Error(`unknown scenario: ${scenario}`);
}

function otherBenefitFor(c, scenario) {
  const out = new Array(HORIZON).fill(0);
  for (const b of c.otherBenefits || []) {
    // A measured benefit counts in every scenario. An assumed one is excluded from the floor.
    if (b.tag === 'assumed' && scenario === 'floor') continue;
    b.annual.forEach((x, i) => { out[i] += x; });
  }
  return out;
}

function compute(vals, other) {
  const s = Math.max(0, vals.t0 - (vals.t1 + vals.v));
  const adoption = [vals.a1, vals.a2, vals.a3];
  const years = [];
  const disc = (y) => (1 + vals.k) ** y;

  const cf0 = -vals.I;
  years.push({ y: 0, hours: 0, fte: 0, valueTime: 0, valueOther: 0, value: 0, runCost: 0, cashFlow: cf0, discounted: cf0 });

  let pvTime = 0;
  let pvOther = 0;
  let pvRun = 0;
  let npv = cf0;
  let benefit = 0;
  for (let y = 1; y <= HORIZON; y++) {
    const hours = (vals.N * adoption[y - 1] * vals.Q * vals.D * s) / 60;
    const fte = hours / (vals.D * 8);
    const valueTime = hours * vals.C * vals.r;
    const valueOther = other[y - 1];
    const value = valueTime + valueOther;
    const cashFlow = value - vals.R;
    const discounted = cashFlow / disc(y);
    years.push({ y, hours, fte, valueTime, valueOther, value, runCost: vals.R, cashFlow, discounted });
    pvTime += valueTime / disc(y);
    pvOther += valueOther / disc(y);
    pvRun += vals.R / disc(y);
    npv += discounted;
    benefit += value;
  }

  // Payback on undiscounted cash flow, interpolated within the year it turns positive.
  let payback = null;
  if (vals.I === 0) {
    payback = 0;
  } else {
    let cum = cf0;
    for (let y = 1; y <= HORIZON; y++) {
      const prev = cum;
      cum += years[y].cashFlow;
      if (cum >= 0 && years[y].cashFlow > 0) {
        payback = y - 1 + -prev / years[y].cashFlow;
        break;
      }
    }
  }

  return {
    s, years, npv, payback,
    benefit3y: benefit,
    pvBenefit: pvTime + pvOther,
    pvTimeValue: pvTime,
    pvOtherValue: pvOther,
    pvCost: vals.I + pvRun,
  };
}

// overrides: { key: number } replaces an input value (used by the sensitivity analysis).
export function evaluate(c, { scenario = 'base', overrides = {} } = {}) {
  const check = validateCase(c);
  if (!check.ok) return { blocked: true, errors: check.errors };

  const vals = {};
  for (const key of INPUT_KEYS) {
    vals[key] = key in overrides ? overrides[key] : pickValue(c.inputs[key], key, scenario);
  }
  const result = compute(vals, otherBenefitFor(c, scenario));
  return { blocked: false, scenario, ...result };
}

// Multiplier m on the whole adoption curve at which NPV = 0.
// NPV is linear in m (other benefits do not depend on adoption), so it has a closed form.
export function breakEven(c) {
  const base = evaluate(c, { scenario: 'base' });
  if (base.blocked) return base;
  if (base.pvTimeValue <= 0) {
    return { blocked: false, m: null, reason: 'No time-saving value at base case (net saving per task is zero or negative).' };
  }
  const m = Math.max(0, (base.pvCost - base.pvOtherValue) / base.pvTimeValue);
  const adoption = ['a1', 'a2', 'a3'].map((k) => c.inputs[k].value * m);
  return { blocked: false, m, adoption, feasible: adoption.every((a) => a <= 1) };
}

// One-at-a-time sensitivity of NPV to each assumed input across its low..high range.
export function tornado(c) {
  const base = evaluate(c, { scenario: 'base' });
  if (base.blocked) return base;
  const rows = [];
  for (const key of INPUT_KEYS) {
    const item = c.inputs[key];
    if (item.tag !== 'assumed' || item.low === item.high) continue;
    const atLow = evaluate(c, { overrides: { [key]: item.low } }).npv;
    const atHigh = evaluate(c, { overrides: { [key]: item.high } }).npv;
    rows.push({ key, label: LABELS[key], npvAtLow: atLow, npvAtHigh: atHigh, swing: Math.abs(atHigh - atLow) });
  }
  rows.sort((a, b) => b.swing - a.swing || a.key.localeCompare(b.key));
  return { blocked: false, baseNpv: base.npv, rows };
}

// Everything the result screen needs.
export function summarize(c) {
  const base = evaluate(c, { scenario: 'base' });
  if (base.blocked) return base;
  const floor = evaluate(c, { scenario: 'floor' });
  const upside = evaluate(c, { scenario: 'upside' });

  // Share of base-case benefit (present value) that survives when every assumed input
  // is at its unfavourable end. The rest of the benefit depends on assumptions.
  const robustShare = base.pvBenefit > 0 ? Math.min(1, Math.max(0, floor.pvBenefit / base.pvBenefit)) : 0;

  return {
    blocked: false,
    floor, base, upside,
    robustShare,
    assumedShare: 1 - robustShare,
    breakEven: breakEven(c),
    tornado: tornado(c),
    strategic: c.strategic || [],
  };
}
