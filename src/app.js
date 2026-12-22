// Interface for the Engineering AI Value Case. All calculation is in engine.js.
import { INPUT_KEYS, LABELS, summarize, validateCase } from './engine.js';
import { CURRENCIES, formatMoney, formatNum, formatPct, formatYears, symbol } from './format.js';
import { formatInput, summaryText, toCsv } from './export.js';

const STORE_KEY = 'eavc.v1';

// ---------- small helpers ----------
const $ = (sel, root = document) => root.querySelector(sel);

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

function uid() {
  try { return crypto.randomUUID(); } catch { return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`; }
}

// ---------- storage (always wrapped: it can be missing or throw) ----------
let memoryStore = null;
function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* fall through */ }
  return memoryStore;
}
let saveTimer = null;
function saveStore() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    memoryStore = JSON.parse(JSON.stringify(state));
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
  }, 250);
}

// ---------- input metadata ----------
const META = {
  N: { kind: 'num', unit: 'people', hint: 'Engineers who would use it.' },
  C: { kind: 'money', unit: 'per hour', hint: 'Fully loaded cost of one engineer hour.' },
  Q: { kind: 'num', unit: 'per day', hint: 'How often one engineer does this task on a working day.' },
  D: { kind: 'num', unit: 'days per year', hint: 'Working days per year.' },
  t0: { kind: 'num', unit: 'minutes', hint: 'Time per task today, without AI. Time a real sample if you can.' },
  t1: { kind: 'num', unit: 'minutes', hint: 'Time per task with the AI tool, before checking its output.' },
  v: { kind: 'num', unit: 'minutes', hint: 'Time spent checking the AI answer against its source.' },
  a1: { kind: 'pct', unit: '% of engineers', hint: 'Share of the engineers above who actually use it in year 1.' },
  a2: { kind: 'pct', unit: '% of engineers', hint: 'Year 2.' },
  a3: { kind: 'pct', unit: '% of engineers', hint: 'Year 3.' },
  r: { kind: 'pct', unit: '% of saved time', hint: 'Share of the saved time that becomes real value, for example work redeployed or cost avoided. Required. There is no default.' },
  I: { kind: 'money', unit: 'one-time', hint: 'Build, set-up, integration and training.' },
  R: { kind: 'money', unit: 'per year', hint: 'Licences, hosting, support and maintenance.' },
  k: { kind: 'pct', unit: '% per year', hint: 'Discount rate, usually the cost of capital.' },
};
const GROUPS = [
  { title: 'People and volume', keys: ['N', 'C', 'Q', 'D'] },
  { title: 'Time per task', keys: ['t0', 't1', 'v'] },
  { title: 'Adoption', keys: ['a1', 'a2', 'a3'] },
  { title: 'From saved time to value', keys: ['r'] },
  { title: 'Costs and discounting', keys: ['I', 'R', 'k'] },
];
const DEFAULT_TAG = { N: 'measured', Q: 'measured', D: 'measured', t0: 'measured' };

const NEEDS_PHRASE = {
  BAD_VALUE: 'a number', MISSING_INPUT: 'a value', MEASURED_NEEDS_SOURCE: 'a source', MEASURED_NEEDS_DATE: 'a date',
  MEASURED_NEEDS_N: 'a sample size (n)', ASSUMED_NEEDS_RATIONALE: 'a rationale', ASSUMED_NEEDS_RANGE: 'low and high values',
};

// ---------- state ----------
let state = { cases: [], activeId: null };
const active = () => state.cases.find((c) => c.id === state.activeId);

function blankCase(name = 'New use case') {
  const inputs = {};
  for (const k of INPUT_KEYS) if (k !== 'r') inputs[k] = { tag: DEFAULT_TAG[k] || 'assumed' };
  return { id: uid(), name, currency: 'INR', illustrative: false, inputs, otherBenefits: [], strategic: [] };
}

function ensureItem(c, key) {
  if (!c.inputs[key]) c.inputs[key] = { tag: DEFAULT_TAG[key] || 'assumed' };
  return c.inputs[key];
}

// number <-> text, with percent kept as a fraction in the data
function toText(kind, x) {
  if (x === undefined || x === null || Number.isNaN(x)) return '';
  if (kind === 'pct') return String(Number((x * 100).toPrecision(12)));
  return String(x);
}
function fromText(kind, text) {
  const t = String(text).replace(/,/g, '').trim();
  if (t === '') return undefined;
  const n = Number(t);
  if (!Number.isFinite(n)) return NaN;
  return kind === 'pct' ? n / 100 : n;
}

// Optional rows that are completely blank are ignored, so adding a row never hides the result.
function cleaned(c) {
  const blankBenefit = (b) => !String(b.name || '').trim() && (!b.annual || b.annual.every((x) => x === undefined || x === '' || Number.isNaN(x))) && !String(b.source || b.rationale || '').trim();
  return {
    ...c,
    otherBenefits: (c.otherBenefits || []).filter((b) => !blankBenefit(b)),
    strategic: (c.strategic || []).filter((s) => String(s.text || '').trim()),
  };
}

function friendlyKey(k) {
  let m = /^otherBenefits\[(\d+)\]$/.exec(k);
  if (m) return `Other benefit line ${Number(m[1]) + 1}`;
  m = /^strategic\[(\d+)\]$/.exec(k);
  if (m) return `Strategic benefit ${Number(m[1]) + 1}`;
  return LABELS[k] || k;
}

// ---------- change handling ----------
function changed({ rebuildEditor = false } = {}) {
  saveStore();
  if (rebuildEditor) renderEditor();
  refreshRowStatus();
  renderBanner();
  renderResult();
  renderSticky();
}

// ---------- case bar ----------
function renderCaseBar() {
  const sel = $('#case-select');
  sel.replaceChildren(...state.cases.map((c) => h('option', { value: c.id, selected: c.id === state.activeId }, c.name || 'Untitled')));
  sel.value = state.activeId;
}

function renderBanner() {
  const c = active();
  const b = $('#banner');
  if (!c || !c.illustrative) { b.hidden = true; return; }
  b.hidden = false;
  b.replaceChildren(
    h('p', {}, h('strong', {}, 'Illustrative data. '), 'These figures are invented. They are not benchmarks and do not describe any real organization.'),
    h('button', { type: 'button', onclick: () => { c.illustrative = false; changed(); } }, 'I replaced it with my own data'),
  );
}

// ---------- editor ----------
const rowStatus = new Map(); // key -> element showing what is still needed

function renderEditor() {
  const c = active();
  const root = $('#editor');
  rowStatus.clear();
  if (!c) { root.replaceChildren(); return; }

  const nameCard = h('div', { class: 'card' },
    h('div', { class: 'name-row' },
      h('div', {},
        h('label', { class: 'field-label', for: 'case-name' }, 'Use case name'),
        h('input', { type: 'text', id: 'case-name', value: c.name, oninput: (e) => { c.name = e.target.value; saveStore(); renderCaseBar(); renderResult(); } }),
      ),
      h('div', {},
        h('label', { class: 'field-label', for: 'case-cur' }, 'Currency'),
        h('select', { id: 'case-cur', onchange: (e) => { c.currency = e.target.value; changed({ rebuildEditor: true }); } },
          CURRENCIES.map((code) => h('option', { value: code, selected: code === c.currency }, `${symbol(code)} ${code}`))),
      ),
    ),
    h('p', { class: 'note' }, 'Tag every input. ', h('strong', {}, 'Measured'), ' needs a source, a date and a sample size. ', h('strong', {}, 'Assumed'), ' needs a reason and a low and high value. Strategic benefits are listed separately and never counted in money.'),
  );

  const groups = GROUPS.map((g) => h('div', { class: 'card' }, h('h3', {}, g.title), g.keys.map((k) => buildRow(c, k))));
  root.replaceChildren(nameCard, ...groups, buildOtherBenefits(c), buildStrategic(c));
  refreshRowStatus();
}

function buildRow(c, key) {
  const meta = META[key];
  const wrap = h('div', { class: 'row', 'data-key': key });
  const draw = () => {
    const item = c.inputs[key] || { tag: DEFAULT_TAG[key] || 'assumed' };
    const id = `in-${key}`;
    const isMoney = meta.kind === 'money';

    const tagControl = key === 'r'
      ? h('span', { class: 'tags locked', title: 'The realization factor is always an assumption' }, 'Assumed, required')
      : h('div', { class: 'tags', role: 'group', 'aria-label': `Evidence type for ${LABELS[key]}` },
        ['measured', 'assumed'].map((t) => h('button', {
          type: 'button', 'aria-pressed': String(item.tag === t),
          onclick: () => { ensureItem(c, key).tag = t; draw(); changed(); },
        }, t === 'measured' ? 'Measured' : 'Assumed')));

    const valueInput = h('input', {
      type: 'text', inputmode: 'decimal', id, autocomplete: 'off',
      value: toText(meta.kind, item.value), 'aria-describedby': `${id}-hint ${id}-need`,
      oninput: (e) => { ensureItem(c, key).value = fromText(meta.kind, e.target.value); changed(); },
    });

    const extra = item.tag === 'measured'
      ? h('div', { class: 'extra' },
        textField(c, key, 'source', 'Source', 'e.g. two-week time log', item.source),
        h('div', { class: 'pair' },
          dateField(c, key, item.date),
          numField(c, key, 'n', 'Sample size (n)', item.n),
        ))
      : h('div', { class: 'extra' },
        h('div', { class: 'pair' },
          rangeField(c, key, 'low', 'Low', meta, item.low),
          rangeField(c, key, 'high', 'High', meta, item.high),
        ),
        textField(c, key, 'rationale', 'Why this value and range', 'The reason, in a sentence', item.rationale, true),
      );

    wrap.replaceChildren(
      h('div', { class: 'row-head' }, h('label', { for: id }, LABELS[key]), tagControl),
      h('p', { class: 'hint', id: `${id}-hint` }, meta.hint),
      h('div', { class: 'value-line' },
        isMoney ? h('span', { class: 'unit' }, symbol(c.currency)) : null,
        valueInput,
        h('span', { class: 'unit' }, meta.unit),
      ),
      extra,
      (() => { const p = h('p', { class: 'needs', id: `${id}-need` }); rowStatus.set(key, p); return p; })(),
    );
  };
  draw();
  return wrap;
}

function textField(c, key, field, label, placeholder, value, multiline = false) {
  const id = `in-${key}-${field}`;
  const handler = (e) => { ensureItem(c, key)[field] = e.target.value; changed(); };
  return h('div', {},
    h('label', { for: id }, label),
    multiline
      ? h('textarea', { id, placeholder, value: value || '', oninput: handler })
      : h('input', { type: 'text', id, placeholder, value: value || '', oninput: handler }),
  );
}
function dateField(c, key, value) {
  const id = `in-${key}-date`;
  return h('div', {}, h('label', { for: id }, 'Date measured'),
    h('input', { type: 'date', id, value: value || '', oninput: (e) => { ensureItem(c, key).date = e.target.value; changed(); } }));
}
function numField(c, key, field, label, value) {
  const id = `in-${key}-${field}`;
  return h('div', {}, h('label', { for: id }, label),
    h('input', {
      type: 'text', inputmode: 'numeric', id, value: value === undefined ? '' : String(value),
      oninput: (e) => { const t = e.target.value.trim(); ensureItem(c, key)[field] = t === '' ? undefined : Number(t); changed(); },
    }));
}
function rangeField(c, key, field, label, meta, value) {
  const id = `in-${key}-${field}`;
  return h('div', {}, h('label', { for: id }, `${label} (${meta.kind === 'pct' ? '%' : meta.kind === 'money' ? symbol(c.currency) : meta.unit})`),
    h('input', {
      type: 'text', inputmode: 'decimal', id, value: toText(meta.kind, value),
      oninput: (e) => { ensureItem(c, key)[field] = fromText(meta.kind, e.target.value); changed(); },
    }));
}

function refreshRowStatus() {
  const c = active();
  if (!c) return;
  const { errors } = validateCase(c);
  for (const [key, el] of rowStatus) {
    const mine = errors.filter((e) => e.key === key);
    const needs = mine.filter((e) => NEEDS_PHRASE[e.code]).map((e) => (key === 'r' && e.code === 'BAD_VALUE' ? 'a value (required, no default)' : NEEDS_PHRASE[e.code]));
    const other = mine.filter((e) => !NEEDS_PHRASE[e.code]).map((e) => e.message.replace(/^[A-Za-z0-9]+: /, ''));
    const parts = [];
    if (needs.length) parts.push(`Still needed: ${needs.join(', ')}.`);
    if (other.length) parts.push(other.join(' '));
    el.textContent = parts.join(' ');
    el.classList.toggle('bad', other.length > 0);
  }
}

// ---------- other benefits and strategic ----------
function buildOtherBenefits(c) {
  const card = h('div', { class: 'card' }, h('h3', {}, 'Other benefit lines (optional)'),
    h('p', { class: 'hint' }, 'For money benefits that are not saved engineering time, such as avoided rework. Measured lines count in every scenario. Assumed lines are left out of the stress floor.'));
  const list = h('div');
  const draw = () => {
    list.replaceChildren(...(c.otherBenefits.length ? [] : [h('p', { class: 'empty-note' }, 'None added.')]),
      ...c.otherBenefits.map((b, i) => h('div', { class: 'list-item' },
        h('div', { class: 'pair' },
          h('div', {}, h('label', { class: 'field-label', for: `ob-${i}-name` }, 'Name'),
            h('input', { type: 'text', id: `ob-${i}-name`, value: b.name || '', oninput: (e) => { b.name = e.target.value; changed(); } })),
          h('div', {}, h('span', { class: 'field-label' }, 'Evidence'),
            h('div', { class: 'tags', role: 'group', 'aria-label': 'Evidence type' },
              ['measured', 'assumed'].map((t) => h('button', { type: 'button', 'aria-pressed': String(b.tag === t), onclick: () => { b.tag = t; draw(); changed(); } }, t === 'measured' ? 'Measured' : 'Assumed')))),
        ),
        h('div', { class: 'pair' },
          [0, 1, 2].map((y) => h('div', {}, h('label', { class: 'field-label', for: `ob-${i}-y${y}` }, `Year ${y + 1} (${symbol(c.currency)})`),
            h('input', { type: 'text', inputmode: 'decimal', id: `ob-${i}-y${y}`, value: b.annual && b.annual[y] !== undefined ? String(b.annual[y]) : '', oninput: (e) => { b.annual = b.annual || [undefined, undefined, undefined]; const t = e.target.value.replace(/,/g, '').trim(); b.annual[y] = t === '' ? undefined : Number(t); changed(); } }))),
        ),
        b.tag === 'measured'
          ? h('div', { class: 'pair' },
            h('div', {}, h('label', { class: 'field-label', for: `ob-${i}-src` }, 'Source'), h('input', { type: 'text', id: `ob-${i}-src`, value: b.source || '', oninput: (e) => { b.source = e.target.value; changed(); } })),
            h('div', {}, h('label', { class: 'field-label', for: `ob-${i}-date` }, 'Date'), h('input', { type: 'date', id: `ob-${i}-date`, value: b.date || '', oninput: (e) => { b.date = e.target.value; changed(); } })),
            h('div', {}, h('label', { class: 'field-label', for: `ob-${i}-n` }, 'Sample size (n)'), h('input', { type: 'text', inputmode: 'numeric', id: `ob-${i}-n`, value: b.n === undefined ? '' : String(b.n), oninput: (e) => { const t = e.target.value.trim(); b.n = t === '' ? undefined : Number(t); changed(); } })))
          : h('div', {}, h('label', { class: 'field-label', for: `ob-${i}-why` }, 'Why this value'), h('input', { type: 'text', id: `ob-${i}-why`, value: b.rationale || '', oninput: (e) => { b.rationale = e.target.value; changed(); } })),
        h('div', {}, h('button', { type: 'button', class: 'danger', onclick: () => { c.otherBenefits.splice(i, 1); draw(); changed(); } }, 'Remove line')),
      )));
  };
  draw();
  card.append(list, h('button', { type: 'button', onclick: () => { c.otherBenefits.push({ name: '', tag: 'assumed', annual: [undefined, undefined, undefined] }); draw(); changed(); } }, 'Add a benefit line'));
  return card;
}

function buildStrategic(c) {
  const card = h('div', { class: 'card' }, h('h3', {}, 'Strategic benefits (never counted in money)'),
    h('p', { class: 'hint' }, 'Things that matter but cannot be priced honestly. They appear next to the result.'));
  const list = h('div');
  const draw = () => {
    list.replaceChildren(...(c.strategic.length ? [] : [h('p', { class: 'empty-note' }, 'None added.')]),
      ...c.strategic.map((s, i) => h('div', { class: 'list-item' },
        h('div', {}, h('label', { class: 'field-label', for: `st-${i}` }, 'Benefit'),
          h('input', { type: 'text', id: `st-${i}`, value: s.text || '', oninput: (e) => { s.text = e.target.value; changed(); } })),
        h('div', { class: 'pair' },
          h('div', {}, h('label', { class: 'field-label', for: `st-${i}-r` }, 'Importance'),
            h('select', { id: `st-${i}-r`, onchange: (e) => { s.rating = e.target.value; changed(); } },
              ['high', 'medium', 'low'].map((r) => h('option', { value: r, selected: s.rating === r }, r[0].toUpperCase() + r.slice(1))))),
          h('div', {}, h('span', { class: 'field-label' }, ' '), h('button', { type: 'button', class: 'danger', onclick: () => { c.strategic.splice(i, 1); draw(); changed(); } }, 'Remove')),
        ))));
  };
  draw();
  card.append(list, h('button', { type: 'button', onclick: () => { c.strategic.push({ text: '', rating: 'medium' }); draw(); changed(); } }, 'Add a strategic benefit'));
  return card;
}

// ---------- result ----------
function money(c, v, compact = true) { return formatMoney(v, c.currency, { compact }); }

function renderResult() {
  const raw = active();
  const root = $('#result');
  if (!raw) { root.replaceChildren(); return; }
  const c = cleaned(raw);
  const s = summarize(c);

  if (s.blocked) {
    const keys = [...new Set(s.errors.map((e) => e.key).filter(Boolean))];
    const shown = keys.slice(0, 10);
    root.replaceChildren(h('div', { class: 'card blocked' },
      h('h2', {}, 'No result yet'),
      h('p', {}, s.errors.some((e) => e.code === 'R_REQUIRED' || (e.key === 'r'))
        ? 'The realization factor must be entered before a result is shown. It has no default, because it is the assumption that matters most.'
        : 'Complete the inputs below to see the value case.'),
      h('p', { class: 'note' }, 'Still incomplete:'),
      h('ul', {}, shown.map((k) => h('li', {}, friendlyKey(k))), keys.length > shown.length ? h('li', {}, `and ${keys.length - shown.length} more`) : null),
    ));
    return;
  }

  const { base, floor, upside, breakEven: be, tornado: tor } = s;
  const neg = (v) => (v < 0 ? ' neg' : '');
  const noSaving = base.s === 0;

  const headline = h('div', { class: 'card headline' },
    h('h3', {}, 'Net present value over 3 years'),
    h('div', { class: `big${neg(base.npv)}` }, money(c, base.npv)),
    h('div', { class: 'note' }, base.npv >= 0 ? 'Base case: positive after costs and discounting.' : 'Base case: negative after costs and discounting.'),
    h('div', { class: 'three' },
      h('div', {}, h('div', { class: 'k' }, 'Stress floor'), h('div', { class: `v${neg(floor.npv)}` }, money(c, floor.npv))),
      h('div', {}, h('div', { class: 'k' }, 'Base'), h('div', { class: `v${neg(base.npv)}` }, money(c, base.npv))),
      h('div', {}, h('div', { class: 'k' }, 'Upside'), h('div', { class: `v${neg(upside.npv)}` }, money(c, upside.npv))),
    ),
    h('p', { class: 'note' }, 'Stress floor and upside put every assumed input at its worst or best end at once. They bound the case; they are not forecasts.'),
  );

  const evidence = h('div', { class: 'card' },
    h('h3', {}, 'How much is evidence?'),
    noSaving ? h('div', { class: 'warnbox' }, 'Net time saving per task is zero or negative, so the case has no time-saving value. Check the AI-assisted and verification times.') : null,
    h('div', {}, h('strong', {}, formatPct(s.robustShare)), ' of the base benefit survives when every assumption is at its worst end.'),
    h('div', { class: 'bar', role: 'img', 'aria-label': `${formatPct(s.robustShare)} of base benefit survives the stress floor` }, h('span', { style: `width:${Math.round(s.robustShare * 100)}%` })),
    h('div', { class: 'bar-legend' }, h('span', {}, `Survives: ${formatPct(s.robustShare)}`), h('span', {}, `Depends on assumptions: ${formatPct(s.assumedShare)}`)),
  );

  const beText = be.m === null ? be.reason
    : be.feasible ? `${be.adoption.map((a) => formatPct(a, 0)).join(' / ')} in years 1 to 3`
      : 'Needs more than 100% adoption';
  const facts = h('div', { class: 'card' },
    h('h3', {}, 'Key figures (base case)'),
    h('div', { class: 'facts' },
      h('div', {}, h('div', { class: 'k' }, 'Net saving per task'), h('div', { class: 'v' }, `${formatNum(base.s, 1)} min`)),
      h('div', {}, h('div', { class: 'k' }, 'Payback'), h('div', { class: 'v' }, formatYears(base.payback))),
      h('div', {}, h('div', { class: 'k' }, 'Capacity released, year 3'), h('div', { class: 'v' }, `${formatNum(base.years[3].fte, 2)} FTE`)),
      h('div', {}, h('div', { class: 'k' }, 'Break-even adoption'), h('div', { class: 'v' }, beText)),
    ),
    h('p', { class: 'note' }, 'Released capacity is hours, not money. Only the realization factor turns it into value.'),
  );

  const narrow = (root.clientWidth || 600) < 480;
  const cols = narrow ? ['Year', 'Hours', 'Value', 'Cash flow'] : ['Year', 'Hours', 'FTE', 'Value', 'Run cost', 'Cash flow'];
  const grouped = (x) => Math.round(x).toLocaleString('en-IN');
  const table = h('div', { class: 'card' },
    h('h3', {}, 'Base case by year'),
    h('div', { class: 'tablewrap' }, h('table', {},
      h('thead', {}, h('tr', {}, cols.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, base.years.map((y) => {
        const zero = y.y === 0;
        const cells = [
          h('td', {}, zero ? (narrow ? '0' : '0 (one-time)') : String(y.y)),
          h('td', {}, zero ? '' : grouped(y.hours)),
        ];
        if (!narrow) cells.push(h('td', {}, zero ? '' : formatNum(y.fte, 2)));
        cells.push(h('td', {}, zero ? '' : money(c, y.value, true)));
        if (!narrow) cells.push(h('td', {}, zero ? '' : money(c, y.runCost, true)));
        cells.push(h('td', { class: y.cashFlow < 0 ? 'neg' : '' }, money(c, y.cashFlow, true)));
        return h('tr', {}, cells);
      })),
    )),
    narrow ? h('p', { class: 'note' }, 'Exact figures, FTE and run cost are in the downloaded CSV.') : null,
  );

  const strategic = s.strategic.filter((t) => t.text && t.text.trim());
  const strat = h('div', { class: 'card' },
    h('h3', {}, 'Strategic benefits (not in the money figures)'),
    strategic.length
      ? h('ul', {}, strategic.map((t) => h('li', {}, `${t.text} `, h('span', { class: 'chip' }, t.rating))))
      : h('p', { class: 'empty-note' }, 'None listed.'),
  );

  const actions = h('div', { class: 'card' },
    h('h3', {}, 'Take it with you'),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'primary', onclick: () => copyText(summaryText(c, s)) }, 'Copy summary'),
      h('button', { type: 'button', onclick: () => download(`${slug(c.name)}.json`, JSON.stringify({ cases: [raw] }, null, 2), 'application/json') }, 'Download JSON'),
      h('button', { type: 'button', onclick: () => download(`${slug(c.name)}.csv`, toCsv(c, s), 'text/csv') }, 'Download CSV'),
    ),
  );

  root.replaceChildren(headline, evidence, facts, buildTornado(c, tor), table, strat, actions);
}

function buildTornado(c, tor) {
  const card = h('div', { class: 'card tornado' }, h('h3', {}, 'What could break it? (NPV swing per assumed input)'));
  if (!tor.rows.length) { card.append(h('p', { class: 'empty-note' }, 'No assumed inputs with a range.')); return card; }

  const rows = tor.rows;
  const all = rows.flatMap((r) => [r.npvAtLow, r.npvAtHigh]).concat(tor.baseNpv, 0);
  const min = Math.min(...all), max = Math.max(...all);
  const span = max - min || 1;
  const W = Math.max(280, Math.min(640, ($('#result').clientWidth || 600) - 30)), pad = 10, plot = W - pad * 2;
  const x = (v) => pad + ((v - min) / span) * plot;
  const rowH = 58, top = 8;
  const H = top + rows.length * rowH + 22;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Tornado chart. Largest driver: ${rows[0].label}.`);
  const add = (tag, attrs, text) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text !== undefined) el.textContent = text;
    svg.append(el);
    return el;
  };

  const bottom = top + rows.length * rowH;
  if (min < 0 && max > 0) add('line', { x1: x(0), x2: x(0), y1: top, y2: bottom, class: 't-zero' });
  add('line', { x1: x(tor.baseNpv), x2: x(tor.baseNpv), y1: top, y2: bottom, class: 't-axis' });

  rows.forEach((r, i) => {
    const y0 = top + i * rowH;
    const lo = c.inputs[r.key].low, hi = c.inputs[r.key].high;
    add('text', { x: pad, y: y0 + 14, 'font-size': 14, 'font-weight': 600 }, r.label);
    add('text', { x: W - pad, y: y0 + 14, 'font-size': 12.5, 'text-anchor': 'end', class: 'sub' }, `${formatInput(r.key, lo, c.currency)} to ${formatInput(r.key, hi, c.currency)}`);
    const barY = y0 + 22, barH = 16;
    const a = Math.min(r.npvAtLow, r.npvAtHigh), b = Math.max(r.npvAtLow, r.npvAtHigh);
    const bx = x(tor.baseNpv);
    if (a < tor.baseNpv) add('rect', { x: x(a), y: barY, width: Math.max(1, bx - x(a)), height: barH, class: 't-down', rx: 2 });
    if (b > tor.baseNpv) add('rect', { x: bx, y: barY, width: Math.max(1, x(b) - bx), height: barH, class: 't-up', rx: 2 });
    const labelLeft = x(a) > 90;
    add('text', { x: labelLeft ? x(a) - 4 : x(a) + 2, y: barY + barH + 13 - 2, 'font-size': 12, 'text-anchor': labelLeft ? 'end' : 'start', class: 'sub' }, money(c, a));
    const labelRight = x(b) < W - 90;
    add('text', { x: labelRight ? x(b) + 4 : x(b) - 2, y: barY + barH + 13 - 2, 'font-size': 12, 'text-anchor': labelRight ? 'start' : 'end', class: 'sub' }, money(c, b));
  });
  add('text', { x: Math.min(Math.max(x(tor.baseNpv), 40), W - 40), y: bottom + 16, 'font-size': 12, 'text-anchor': 'middle', class: 'sub' }, `Base ${money(c, tor.baseNpv)}`);

  card.append(svg, h('p', { class: 'legend-note' }, 'Each bar moves one input from its low to its high value with all others at base. Red extends left, to a lower NPV than base. Teal extends right, to a higher one. The dashed line marks NPV of zero.'));
  return card;
}

function renderSticky() {
  const raw = active();
  const bar = $('#stickybar');
  if (!raw) { bar.hidden = true; return; }
  const c = cleaned(raw);
  const s = summarize(c);
  bar.hidden = false;
  bar.replaceChildren(
    h('span', {}, s.blocked ? 'No result yet' : `Base NPV ${money(c, s.base.npv)}`),
    h('span', {}, 'See result ↓'),
  );
}

// ---------- actions ----------
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2200);
}
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Summary copied');
  } catch {
    const ta = h('textarea', { 'aria-hidden': 'true', style: 'position:fixed;left:-9999px' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
    toast(ok ? 'Summary copied' : 'Copy failed. Use Download instead.');
  }
}
const slug = (s) => (s || 'case').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'case';
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function selectCase(id) {
  state.activeId = id;
  saveStore();
  renderCaseBar();
  renderEditor();
  renderBanner();
  renderResult();
  renderSticky();
}

function wireCaseBar() {
  $('#case-select').addEventListener('change', (e) => selectCase(e.target.value));
  $('#btn-new').addEventListener('click', () => {
    const c = blankCase();
    state.cases.push(c);
    selectCase(c.id);
    toast('New case. Fill in the inputs.');
  });
  $('#btn-dup').addEventListener('click', () => {
    const src = active();
    if (!src) return;
    const copy = JSON.parse(JSON.stringify(src));
    copy.id = uid();
    copy.name = `${src.name} (copy)`;
    state.cases.push(copy);
    selectCase(copy.id);
  });
  const del = $('#btn-delete');
  del.addEventListener('click', () => {
    if (!del.classList.contains('armed')) {
      del.classList.add('armed');
      del.textContent = 'Click again to delete';
      del.timer = setTimeout(() => { del.classList.remove('armed'); del.textContent = 'Delete'; }, 3000);
      return;
    }
    clearTimeout(del.timer);
    del.classList.remove('armed');
    del.textContent = 'Delete';
    state.cases = state.cases.filter((c) => c.id !== state.activeId);
    if (!state.cases.length) state.cases.push(blankCase());
    selectCase(state.cases[0].id);
  });
  const file = $('#file-import');
  $('#btn-import').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const list = Array.isArray(data.cases) ? data.cases : data.inputs ? [data] : null;
      if (!list || !list.every((c) => c && typeof c.inputs === 'object')) throw new Error('shape');
      const added = list.map((c) => ({
        otherBenefits: [], strategic: [], currency: 'INR', ...c, id: uid(), name: String(c.name || 'Imported case'),
        illustrative: Boolean(c.illustrative ?? data.illustrative),
      }));
      state.cases.push(...added);
      selectCase(added[0].id);
      toast(`Imported ${added.length} case${added.length > 1 ? 's' : ''}`);
    } catch {
      toast('That file is not a case export from this tool.');
    }
  });
}

// ---------- start ----------
// In the built single-file page the build step replaces this function with the data itself.
async function loadExample() {
  const res = await fetch('data/example-cases.json');
  return res.json();
}

async function init() {
  const saved = loadStore();
  if (saved && Array.isArray(saved.cases) && saved.cases.length) {
    state = saved;
    if (!state.cases.some((c) => c.id === state.activeId)) state.activeId = state.cases[0].id;
  } else {
    try {
      const data = await loadExample();
      state.cases = data.cases.map((c) => ({ otherBenefits: [], strategic: [], ...c, illustrative: true }));
    } catch {
      state.cases = [blankCase()];
      toast('Example data could not be loaded. Serve this folder over http to see it.');
    }
    state.activeId = state.cases[0].id;
  }
  wireCaseBar();
  lastW = $('#result').clientWidth;
  renderCaseBar();
  renderEditor();
  renderBanner();
  renderResult();
  renderSticky();
}

let lastW = 0;
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const w = $('#result').clientWidth;
    if (Math.abs(w - lastW) > 20) { lastW = w; renderResult(); }
  }, 200);
});

init();
