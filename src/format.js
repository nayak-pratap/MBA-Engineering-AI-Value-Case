// Number and money formatting. Pure functions, no DOM.

const SYMBOLS = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };
export const CURRENCIES = Object.keys(SYMBOLS);
export const symbol = (code) => SYMBOLS[code] ?? code ?? '';

const MINUS = '−';

// Indian digit grouping: 27,33,621
function groupIndian(n) {
  const s = String(Math.abs(Math.round(n)));
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

function groupWestern(n) {
  return String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// compact: 27.3 lakh, 1.65 crore (INR) or 2.73M (others).
export function formatMoney(value, code = 'INR', { compact = false } = {}) {
  if (!Number.isFinite(value)) return '—';
  const sym = symbol(code);
  const abs = Math.abs(value);
  const sign = Math.round(abs) === 0 ? '' : value < 0 ? MINUS : '';
  let body;
  if (code === 'INR') {
    if (compact && abs >= 1e7) body = `${(abs / 1e7).toFixed(2)} crore`;
    else if (compact && abs >= 1e5) body = `${(abs / 1e5).toFixed(1)} lakh`;
    else body = groupIndian(abs);
  } else if (compact && abs >= 1e9) body = `${(abs / 1e9).toFixed(2)}B`;
  else if (compact && abs >= 1e6) body = `${(abs / 1e6).toFixed(2)}M`;
  else if (compact && abs >= 1e4) body = `${(abs / 1e3).toFixed(1)}K`;
  else body = groupWestern(abs);
  return `${sign}${sym}${body}`;
}

export function formatPct(x, digits = 0) {
  if (!Number.isFinite(x)) return '—';
  return `${(x * 100).toFixed(digits)}%`;
}

export function formatNum(x, digits = 2) {
  if (!Number.isFinite(x)) return '—';
  const s = x.toFixed(digits);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

export function formatYears(p) {
  if (p === null || p === undefined) return 'not within 3 years';
  if (p === 0) return 'immediate';
  return `${p.toFixed(1)} years`;
}
