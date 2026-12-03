// Reads an OPay .xlsx statement. Pure functions: no network, no storage.
import { unzipSync, strFromU8 } from '../vendor/fflate.js';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
const texts = (s) => [...s.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => unxml(m[1])).join('');
const colIndex = (ref) => [...ref.match(/^[A-Z]+/)[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

function sheetRows(xml, shared) {
  const rows = [];
  for (const r of xml.matchAll(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
    const row = [];
    for (const c of (r[1] || '').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const ref = /\br="([A-Z]+\d+)"/.exec(c[1]);
      const type = /\bt="(\w+)"/.exec(c[1])?.[1];
      const body = c[2] || '';
      const v = /<(?:\w+:)?v[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1];
      row[ref ? colIndex(ref[1]) : row.length] =
        type === 's' ? shared[+v] ?? '' : type === 'inlineStr' ? texts(body) : v === undefined ? '' : unxml(v);
    }
    rows.push(row);
  }
  return rows;
}

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function toDate(s) {
  const m = /^(\d{1,2})\s+([A-Za-z]{3})\w*\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(String(s).trim());
  if (!m) return null;
  const mo = MON.indexOf(m[2].toLowerCase());
  return mo < 0 ? null : new Date(+m[3], mo, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}
export const num = (s) => { const n = parseFloat(String(s ?? '').replace(/[₦,\s]/g, '')); return Number.isFinite(n) ? Math.abs(n) : 0; };

export function parseStatement(bytes) {
  let files;
  try { files = unzipSync(bytes, { filter: (f) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(f.name) && f.originalSize < 150e6 }); }
  catch { throw new Error('We could not open this file. Download your statement from OPay as Excel (.xlsx) or PDF and try again.'); }
  const shared = files['xl/sharedStrings.xml']
    ? [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => texts(m[1])) : [];
  const out = { name: '', wallet: [], savings: [] };
  for (const key of Object.keys(files).filter((k) => k.includes('sheet') && k.includes('worksheets')).sort()) {
    const rows = sheetRows(strFromU8(files[key]), shared);
    const h = rows.findIndex((r) => r.some((c) => /trans\.?\s*date/i.test(c || '')));
    if (h < 0) continue;
    const head = rows[h].map((c) => String(c || ''));
    const at = (re) => head.findIndex((c) => re.test(c));
    const col = { date: at(/trans\.?\s*date/i), desc: at(/descr/i), debit: at(/debit/i), credit: at(/credit/i) };
    if (Object.values(col).some((i) => i < 0)) continue;
    const top = rows.slice(0, h).flat().filter(Boolean).join(' ');
    for (const r of rows.slice(0, h)) { const i = r.findIndex((c) => /account name/i.test(c || '')); if (i >= 0) out.name ||= r[i + 1] || ''; }
    const list = /savings account|owealth/i.test(top) ? out.savings : out.wallet;
    for (const r of rows.slice(h + 1)) {
      const t = toDate(r[col.date]);
      if (t && r[col.desc]) list.push({ t, d: r[col.desc].trim(), out: num(r[col.debit]), in: num(r[col.credit]) });
    }
  }
  if (!out.wallet.length) throw new Error('We found no OPay payments in this file. Check that it is your OPay statement in Excel (.xlsx) format.');
  return out;
}
