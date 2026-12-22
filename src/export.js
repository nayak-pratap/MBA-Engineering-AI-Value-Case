// Plain-text summary and CSV export. Pure functions, no DOM.
import { LABELS, INPUT_KEYS } from './engine.js';
import { formatMoney, formatPct, formatNum, formatYears } from './format.js';

const PCT_KEYS = new Set(['a1', 'a2', 'a3', 'r', 'k']);
const MONEY_KEYS = new Set(['C', 'I', 'R']);

export function formatInput(key, x, currency) {
  if (!Number.isFinite(x)) return '—';
  if (PCT_KEYS.has(key)) return formatPct(x, 1).replace(/\.0%$/, '%');
  if (MONEY_KEYS.has(key)) return formatMoney(x, currency);
  return formatNum(x);
}

export function summaryText(c, s) {
  const cur = c.currency;
  const m = (v) => formatMoney(v, cur, { compact: true });
  const lines = [];
  lines.push(`${c.name}`);
  if (c.illustrative) lines.push('(Illustrative data, not a real organization)');
  lines.push('');
  if (s.blocked) {
    lines.push('No result yet. Still needed:');
    for (const e of s.errors) lines.push(`- ${e.message}`);
    return lines.join('\n');
  }
  lines.push('Three-year value case');
  lines.push(`Base NPV: ${m(s.base.npv)}   Stress floor: ${m(s.floor.npv)}   Upside: ${m(s.upside.npv)}`);
  lines.push(`Payback (base): ${formatYears(s.base.payback)}`);
  const be = s.breakEven;
  if (be.m === null) lines.push(`Break-even adoption: ${be.reason}`);
  else lines.push(`Break-even adoption: ${be.adoption.map((a) => formatPct(a, 1)).join(', ')} in years 1 to 3${be.feasible ? '' : ' (above 100%, not reachable)'}`);
  lines.push(`Benefit that survives the stress floor: ${formatPct(s.robustShare)} (the other ${formatPct(s.assumedShare)} depends on assumptions)`);
  lines.push('');
  lines.push('Base case by year');
  for (const y of s.base.years.slice(1)) {
    lines.push(`Year ${y.y}: ${formatNum(y.hours, 0)} hours released (${formatNum(y.fte, 2)} FTE), realized value ${m(y.value)}, cash flow ${m(y.cashFlow)}`);
  }
  lines.push('');
  lines.push('Biggest drivers of NPV (assumed inputs, low to high):');
  for (const r of s.tornado.rows.slice(0, 5)) {
    const lo = formatInput(r.key, c.inputs[r.key].low, cur);
    const hi = formatInput(r.key, c.inputs[r.key].high, cur);
    lines.push(`- ${r.label}: ${lo} to ${hi} moves NPV between ${m(r.npvAtLow)} and ${m(r.npvAtHigh)}`);
  }
  if (s.strategic.length) {
    lines.push('');
    lines.push('Strategic benefits (not counted in the money figures):');
    for (const t of s.strategic) lines.push(`- ${t.text} (${t.rating})`);
  }
  lines.push('');
  lines.push('Inputs');
  for (const k of INPUT_KEYS) {
    const it = c.inputs[k];
    const evidence = it.tag === 'measured'
      ? `measured: ${it.source}, ${it.date}, n=${it.n}`
      : `assumed (range ${formatInput(k, it.low, cur)} to ${formatInput(k, it.high, cur)}): ${it.rationale}`;
    lines.push(`- ${LABELS[k]}: ${formatInput(k, it.value, cur)} [${evidence}]`);
  }
  return lines.join('\n');
}

function csvCell(x) {
  const s = String(x ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const row = (cells) => cells.map(csvCell).join(',');

export function toCsv(c, s) {
  const out = [];
  out.push(row(['case', c.name]));
  out.push(row(['currency', c.currency]));
  if (c.illustrative) out.push(row(['note', 'Illustrative data']));
  out.push('');
  out.push(row(['input', 'label', 'tag', 'value', 'low', 'high', 'source_or_rationale', 'date', 'n']));
  for (const k of INPUT_KEYS) {
    const it = c.inputs[k] || {};
    out.push(row([k, LABELS[k], it.tag, it.value, it.low, it.high, it.tag === 'measured' ? it.source : it.rationale, it.date, it.n]));
  }
  if (s.blocked) return out.join('\n');
  out.push('');
  out.push(row(['year', 'released_hours', 'fte_released', 'realized_value', 'run_cost', 'cash_flow']));
  for (const y of s.base.years) out.push(row([y.y, y.hours, y.fte, y.value, y.runCost, y.cashFlow]));
  out.push('');
  out.push(row(['scenario', 'npv']));
  out.push(row(['stress_floor', s.floor.npv]));
  out.push(row(['base', s.base.npv]));
  out.push(row(['upside', s.upside.npv]));
  out.push('');
  out.push(row(['sensitivity_input', 'npv_at_low', 'npv_at_high', 'swing']));
  for (const r of s.tornado.rows) out.push(row([r.key, r.npvAtLow, r.npvAtHigh, r.swing]));
  return out.join('\n');
}
