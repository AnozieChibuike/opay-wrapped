// Reads an OPay, Kuda or Moniepoint .xlsx statement. Pure functions: no network, no storage.
import { unzipSync, strFromU8 } from '../vendor/fflate.js';
import { checkTotals, kudaDate, kudaRow, moniDate, moniRow, moniShortRow } from './banks.js';

export const UNKNOWN = 'We do not recognise this file. We can read statements from OPay (Excel or PDF), Kuda (Excel or PDF), PalmPay (PDF), Moniepoint (Excel or PDF) and GTBank (PDF).';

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

function parseKuda(rows) {
  const st = { bank: 'kuda', acct: '', name: '', wallet: [], savings: [], seen: [] };
  const is = (r, re) => r.findIndex((c) => re.test(c || ''));
  const top = rows.findIndex((r) => is(r, /^account number$/i) >= 0);
  if (top >= 0) {
    st.name = rows[top].find((c) => c && !/account number|^date$/i.test(c)) || '';
    st.acct = String(rows[top + 1]?.[is(rows[top], /^account number$/i)] || '').replace(/\D/g, '');
  }
  const h = rows.findIndex((r) => is(r, /^date\/time$/i) >= 0 && is(r, /^category$/i) >= 0);
  const at = Object.fromEntries([['t', /^date\/time$/i], ['inn', /^money in$/i], ['out', /^money out$/i], ['cat', /^category$/i], ['who', /^to\/from$/i], ['desc', /^description$/i]].map(([k, re]) => [k, is(rows[h], re)]));
  if (Object.values(at).some((i) => i < 0)) throw new Error(UNKNOWN);
  for (const r of rows.slice(h + 1)) {
    if (is(r, /^date\/time$/i) >= 0) break; // the savings pockets come after this
    const t = kudaDate(r[at.t]);
    if (t) kudaRow(st, { t, inn: num(r[at.inn]), out: num(r[at.out]), cat: r[at.cat], who: r[at.who], desc: r[at.desc] });
  }
  const s = rows.slice(0, h).findLastIndex?.((r) => is(r, /^money in$/i) >= 0) ?? -1;
  if (s >= 0) checkTotals(st, num(rows[s + 1]?.[is(rows[s], /^money in$/i)]), num(rows[s + 1]?.[is(rows[s], /^money out$/i)]));
  if (!st.wallet.length) throw new Error('This Kuda statement has no payments in it.');
  return st;
}

function parseMoniepoint(rows, h) {
  const st = { bank: 'moniepoint', acct: '', name: '', wallet: [], savings: [], seen: [] };
  const beside = (re) => { for (const r of rows.slice(0, h)) { const i = r.findIndex((c) => re.test(c || '')); if (i >= 0) return r.slice(i + 1).find((c) => c) || ''; } return ''; };
  st.name = String(beside(/^account name:?$/i)).trim(); st.acct = String(beside(/^account number:?$/i)).replace(/\D/g, '');
  const at = Object.fromEntries([['t', /^date$/i], ['type', /^transaction type$/i], ['amt', /^transaction amount/i], ['dr', /^settlement debit/i], ['cr', /^settlement credit/i], ['before', /^balance before/i], ['after', /^balance after/i], ['fee', /^charge/i], ['to', /^beneficiary$/i], ['toBank', /^beneficiary institution$/i], ['from', /^source$/i], ['fromBank', /^source institution$/i], ['desc', /^narration$/i]].map(([k, re]) => [k, rows[h].findIndex((c) => re.test(String(c || '').trim()))]));
  if (Object.values(at).some((i) => i < 0)) throw new Error(UNKNOWN);
  const bad = () => new Error('We could not read every payment in this Moniepoint statement, so the totals would be wrong. Please download it again and retry.');
  const signed = (v) => { const s = String(v ?? '').replace(/[₦,\s]/g, ''); return /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s) ? +s : NaN; };
  for (const r of rows.slice(h + 1)) {
    if (!r.some((c) => String(c || '').trim())) continue;
    if (!String(r[at.t] || '').trim() && !num(r[at.dr]) && !num(r[at.cr])) continue; // a note under the table
    const t = moniDate(r[at.t]), before = signed(r[at.before]), after = signed(r[at.after]);
    if (!t) throw bad();
    if (!num(r[at.dr]) && !num(r[at.cr]) && (Number.isNaN(before) || Number.isNaN(after))) continue; // failed, no money moved
    if (!moniRow(st, { t, type: r[at.type], amt: num(r[at.amt]), dr: num(r[at.dr]), cr: num(r[at.cr]), before, after, fee: num(r[at.fee]), to: r[at.to], toBank: r[at.toBank], from: r[at.from], fromBank: r[at.fromBank], desc: r[at.desc] })) throw bad();
  }
  checkTotals(st, num(beside(/^total credits?:?$/i)), num(beside(/^total debits?:?$/i)));
  if (!st.wallet.length) throw new Error('This Moniepoint statement has no payments in it. Download it again with a longer date range.');
  return st;
}

// Moniepoint's shorter layout: one Narration column, one Balance column.
const moniBad = () => new Error('We could not read every payment in this Moniepoint statement, so the totals would be wrong. Please download it again and retry.');
function parseMoniepointShort(rows, h) {
  const st = { bank: 'moniepoint', acct: '', name: '', wallet: [], savings: [], seen: [] };
  const beside = (re) => { for (const r of rows.slice(0, h)) { const i = r.findIndex((c) => re.test(String(c || '').trim())); if (i >= 0) return String(r.slice(i + 1).find((c) => c) || ''); } return ''; };
  st.name = beside(/^account name:?$/i).trim(); st.acct = beside(/^account number:?$/i).replace(/\D/g, '');
  const kobo = (v) => { const s = String(v ?? '').replace(/[₦,\s]/g, ''); return /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s) ? Math.round(+s * 100) : NaN; };
  const at = Object.fromEntries([['t', /^date$/i], ['desc', /^narration$/i], ['ref', /^reference$/i], ['dr', /^debit/i], ['cr', /^credit/i], ['bal', /^balance/i]].map(([k, re]) => [k, rows[h].findIndex((c) => re.test(String(c || '').trim()))]));
  const list = [];
  for (const r of rows.slice(h + 1)) {
    const dr = kobo(r[at.dr]), cr = kobo(r[at.cr]), bal = kobo(r[at.bal]), t = moniDate(r[at.t]);
    if (!String(r[at.t] || '').trim() && !dr && !cr && Number.isNaN(bal)) continue; // blank row or a note
    if (!t || [dr, cr, bal].some(Number.isNaN)) throw moniBad();
    list.push({ t, dr, cr, bal, desc: String(r[at.desc] || ''), ref: String(r[at.ref] || '') });
  }
  return moniShort(st, list, { open: kobo(beside(/^opening balance:?$/i)), close: kobo(beside(/^closing balance:?$/i)), dr: kobo(beside(/^total debits?:?$/i)), cr: kobo(beside(/^total credits?:?$/i)) });
}

// Proves and adds the rows of the short layout, from Excel or PDF. Amounts are in kobo.
export function moniShort(st, list, want) {
  if (!list.length) throw new Error('This Moniepoint statement has no payments in it. Download it again with a longer date range.');
  // Payments in the same second are printed in any order. So instead of going line by line, match every balance
  // after a payment with the balance before another one. Only the opening and closing balances may be left over.
  const left = new Map();
  const add = (k, n) => left.set(k, (left.get(k) || 0) + n);
  add(want.open, 1); add(want.close, -1);
  for (const r of list) { add(r.bal, 1); add(r.bal - r.cr + r.dr, -1); }
  const sum = (k) => list.reduce((n, r) => n + r[k], 0);
  if ([...left.values()].some(Boolean) || sum('dr') !== want.dr || sum('cr') !== want.cr) throw moniBad();
  // VAT is 7.5% of the transfer fee, and the fee itself is hidden inside the transfer amount.
  const base = (s) => s.replace(/_DEBIT_\d+$/, ''), vat = new Map(list.filter((r) => /^value added tax/i.test(r.desc) && r.dr).map((r) => [base(r.ref), Math.round(r.dr / 0.075)]));
  for (const r of list) if (r.dr || r.cr) moniShortRow(st, { t: r.t, inn: r.cr / 100, out: r.dr / 100, fee: /_DEBIT_0$/.test(r.ref) ? (vat.get(base(r.ref)) || 0) / 100 : 0, desc: r.desc });
  return st;
}

export function parseStatement(bytes) {
  let files;
  try { files = unzipSync(bytes, { filter: (f) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(f.name) && f.originalSize < 150e6 }); }
  catch { throw new Error('We could not open this file. It may be damaged or have a password. Download the statement again and retry.'); }
  const shared = files['xl/sharedStrings.xml']
    ? [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => texts(m[1])) : [];
  const out = { bank: 'opay', acct: '', name: '', wallet: [], savings: [] };
  let known = false;
  for (const key of Object.keys(files).filter((k) => k.includes('sheet') && k.includes('worksheets')).sort()) {
    const rows = sheetRows(strFromU8(files[key]), shared);
    if (rows.some((r) => r.some((c) => /^to\/from$/i.test(c || '')) && r.some((c) => /^category$/i.test(c || '')))) return parseKuda(rows);
    const mh = rows.findIndex((r) => r.some((c) => /^settlement debit/i.test(c || '')) && r.some((c) => /^balance before/i.test(c || '')));
    if (mh >= 0) return parseMoniepoint(rows, mh);
    const sh = rows.findIndex((r) => [/^date$/i, /^narration$/i, /^reference$/i, /^debit/i, /^credit/i, /^balance/i].every((re) => r.some((c) => re.test(String(c || '').trim()))));
    if (sh >= 0 && rows.slice(sh + 1).some((r) => r.some((c) => /_(DEBIT|CREDIT)_\d+$/.test(c || '')))) return parseMoniepointShort(rows, sh);
    const h = rows.findIndex((r) => r.some((c) => /trans\.?\s*date/i.test(c || '')));
    if (h < 0) continue;
    const head = rows[h].map((c) => String(c || ''));
    const at = (re) => head.findIndex((c) => re.test(c));
    const col = { date: at(/trans\.?\s*date/i), desc: at(/descr/i), debit: at(/debit/i), credit: at(/credit/i) };
    if (Object.values(col).some((i) => i < 0)) continue;
    known = true;
    const top = rows.slice(0, h).flat().filter(Boolean).join(' ');
    for (const r of rows.slice(0, h)) { const i = r.findIndex((c) => /account name/i.test(c || '')); if (i >= 0) out.name ||= r[i + 1] || ''; const j = r.findIndex((c) => /account number/i.test(c || '')); if (j >= 0) out.acct ||= String(r[j + 1] || '').replace(/\D/g, ''); }
    const list = /savings account|owealth/i.test(top) ? out.savings : out.wallet;
    for (const r of rows.slice(h + 1)) {
      const t = toDate(r[col.date]);
      if (t && r[col.desc]) list.push({ t, d: r[col.desc].trim(), out: num(r[col.debit]), in: num(r[col.credit]) });
    }
  }
  if (!known) throw new Error(UNKNOWN);
  if (!out.wallet.length) throw new Error('This OPay statement has no payments in it.');
  return out;
}
