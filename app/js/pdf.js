// Reads OPay, Kuda, PalmPay, GTBank and Moniepoint PDF statements on the phone. Gives the same result as parse.js does for Excel.
import { UNKNOWN, moniShort, num, toDate } from './parse.js';
import { checkTotals, gtNames, gtRow, kudaDate, kudaRow, moniDate, palmDate, palmRow } from './banks.js';
import { findHead, readTable } from './table.js';

const DATE = /^\d{1,2} [A-Za-z]{3} \d{4} \d{1,2}:\d{2}/;
const COLS = [['date', /^trans\.?\s*(time|date)/i], ['value', /^value date/i], ['desc', /^description/i], ['debit', /^debit\s*(\(|$)/i], ['credit', /^credit\s*(\(|$)/i], ['bal', /^balance after/i], ['chan', /^channel/i], ['ref', /^transaction ref/i]];
// "Debit Count" and "Total Credit" are summary labels, so COLS must not match them.

// Adds wrapped lines together. A line that breaks after a colon continues without a space.
const join = (lines) => lines.reduce((a, b) => (!a ? b : /:$/.test(a) ? a + b : `${a} ${b}`), '');

export async function readPages(doc, onPage = () => {}) {
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), { items } = await page.getTextContent();
    const [x0, y0, x1, y1] = page.view, w = x1 - x0, h = y1 - y0, side = page.rotate % 180 !== 0;
    const k = 612 / (side ? h : w); // measure everything on the same page width
    // Some banks print the page sideways, so turn each position the way a reader sees it.
    const at = { 0: (x, y) => [x, y], 90: (x, y) => [y - y0, x1 - x], 180: (x, y) => [x1 - x, y1 - y], 270: (x, y) => [y1 - y, x - x0] }[page.rotate] || ((x, y) => [x, y]);
    const list = items.filter((i) => i.str && i.str.trim()).map((i) => { const [x, y] = at(i.transform[4], i.transform[5]); return { s: i.str.trim(), x: x * k, y: y * k, w: i.width * k }; });
    list.h = (side ? w : h) * k;
    pages.push(list);
    page.cleanup(); onPage(n, doc.numPages);
  }
  return pages;
}

// Works out the bank from the table headings.
export function parsePages(pages) {
  const has = (re) => pages.slice(0, 3).some((p) => p.some((i) => re.test(i.s)));
  if (!pages.some((p) => p.length)) throw new Error('This PDF has no readable text. A scanned or photographed copy will not work. Download the statement from your bank app.');
  if (has(/^to\/from$/i) && has(/^date\/time$/i)) return parseKudaPages(pages);
  if (has(/^transaction detail$/i) && has(/^money in \(ngn\)$/i)) return parsePalmPages(pages);
  if (has(COLS[0][1]) && has(/^balance after/i)) return parseOpayPages(pages);
  if (has(/^narration$/i) && has(/^reference$/i) && has(/_(DEBIT|CREDIT)_\d+$/)) return parseMoniPages(pages);
  if (has(/terminal id/i) && has(/^settlement/i)) throw new Error('We cannot read this kind of Moniepoint PDF yet. Please choose Excel when you download your Moniepoint statement.');
  if (pages[0].some((i) => /^customer statement$/i.test(i.s)) && pages[0].some((i) => /guaranty trust bank/i.test(i.s))) return parseGtPages(pages);
  throw new Error(UNKNOWN);
}

const MONEY = /^₦?\s*[\d,]+\.\d\d$/;
const below = (items, l, dx = 14) => items.filter((i) => Math.abs(i.x - l.x) < dx && i.y < l.y && l.y - i.y < 24).sort((a, b) => b.y - a.y)[0]?.s || '';

function parseKudaPages(pages) {
  const st = { bank: 'kuda', acct: '', name: '', wallet: [], savings: [], seen: [] };
  const first = pages[0], an = first.find((i) => /^account number$/i.test(i.s));
  if (an) { st.acct = below(first, an).replace(/\D/g, ''); st.name = first.filter((i) => i.x < an.x - 60 && Math.abs(i.y - an.y) < 22).sort((a, b) => b.y - a.y)[0]?.s || ''; }
  let cols = null, done = false, want = null;
  for (const all of pages) {
    const items = all.filter((i) => !/all rights reserved|licensed by the central|commercial avenue|^page \d+ of/i.test(i.s));
    const head = items.find((i) => /^category$/i.test(i.s) && items.some((x) => /^to\/from$/i.test(x.s) && Math.abs(x.y - i.y) < 4));
    let from = cols ? Infinity : -1, to = -Infinity;
    if (head && !cols) {
      cols = [['t', /^date\/time$/i], ['inn', /^money in$/i], ['out', /^money out$/i], ['cat', /^category$/i], ['who', /^to\/from$/i], ['desc', /^description$/i], ['bal', /^balance$/i]].map(([k, re]) => [k, items.find((i) => re.test(i.s) && Math.abs(i.y - head.y) < 4)?.x]);
      if (cols.some((c) => c[1] === undefined)) throw new Error(UNKNOWN);
      from = head.y - 4;
      // The summary box just above the table holds the totals for the same payments.
      const mi = items.filter((i) => /^money in$/i.test(i.s) && i.y > head.y + 4).sort((a, b) => a.y - b.y)[0], mo = items.filter((i) => /^money out$/i.test(i.s) && i.y > head.y + 4).sort((a, b) => a.y - b.y)[0];
      if (mi && mo) want = [num(below(items, mi)), num(below(items, mo))];
    }
    if (!cols || done) continue;
    // The savings pockets start with another summary box.
    const end = items.filter((i) => /^opening balance$/i.test(i.s) && i.y < from).sort((a, b) => b.y - a.y)[0];
    if (end) { to = end.y + 4; done = true; }
    const body = items.filter((i) => i.y < from && i.y > to);
    const colOf = (i) => { if (i.x > cols[5][1] + 60 && /^₦/.test(i.s)) return 'bal'; let c = ''; for (const [n, at] of cols) if (i.x >= at - 5) c = n; return c === 'bal' ? 'desc' : c; };
    const rows = body.filter((i) => /^\d\d\/\d\d\/\d\d\b/.test(i.s) && i.x < cols[1][1] - 10).sort((a, b) => b.y - a.y);
    rows.forEach((r, n) => {
      const floor = Math.max(rows[n + 1]?.y + 4 || -Infinity, r.y - 110), c = { t: [], inn: [], out: [], cat: [], who: [], desc: [], bal: [] };
      for (const i of body.filter((x) => x.y <= r.y + 3 && x.y > floor).sort((a, b) => b.y - a.y || a.x - b.x)) c[colOf(i)]?.push(i.s);
      const t = kudaDate(c.t.slice(0, 2).join(' ')), val = (k) => { const s = c[k].find((x) => MONEY.test(x)); return s ? num(s) : 0; };
      if (t) kudaRow(st, { t, inn: val('inn'), out: val('out'), cat: c.cat.join(' '), who: c.who.join(' '), desc: c.desc.join(' ') });
    });
  }
  if (want) checkTotals(st, ...want);
  if (!st.wallet.length) throw new Error('This Kuda statement has no payments in it.');
  return st;
}

function parsePalmPages(pages) {
  const st = { bank: 'palmpay', acct: '', name: '', wallet: [], savings: [], seen: [] }, first = pages[0];
  const beside = (re, dy) => { const l = first.find((i) => re.test(i.s)); return l ? first.filter((i) => i !== l && i.x > l.x + 30 && i.x < l.x + 300 && Math.abs(i.y - l.y) < dy).sort((a, b) => b.y - a.y || a.x - b.x).map((i) => i.s).join(' ') : ''; };
  st.name = beside(/^name$/i, 7); st.acct = beside(/^account number$/i, 4).replace(/\D/g, '');
  const total = (re) => { const l = first.find((i) => re.test(i.s)), v = l && first.find((i) => i.x > l.x && i.x < l.x + 200 && Math.abs(i.y - l.y) < 4 && /^₦/.test(i.s)); return v ? num(v.s) : 0; };
  let cols = null, dates = 0;
  for (const items of pages) {
    const h = items.find((i) => /^transaction detail$/i.test(i.s));
    if (h) cols = [['t', /^transaction date$/i], ['desc', /^transaction detail$/i], ['inn', /^money in \(ngn\)$/i], ['out', /^money out \(ngn\)$/i], ['id', /^transaction id$/i]].map(([k, re]) => [k, items.find((i) => re.test(i.s) && Math.abs(i.y - h.y) < 4)?.x]);
    if (!cols || cols.some((c) => c[1] === undefined)) continue;
    const top = h ? h.y - 4 : Infinity, body = items.filter((i) => i.y < top);
    const colOf = (x) => { let c = ''; for (const [n, at] of cols) if (x >= at - 5) c = n; return c; };
    const rows = body.filter((i) => colOf(i.x) === 't' && /^\d\d\/\d\d\/\d{4} /.test(i.s)).map((i) => ({ y: i.y, t: palmDate(i.s), lines: [], amt: 0 }));
    dates += rows.length;
    // Text is centred on its date, so each piece belongs to the nearest date.
    for (const i of body.sort((a, b) => b.y - a.y || a.x - b.x)) {
      const c = colOf(i.x), r = rows.reduce((a, b) => (!a || Math.abs(b.y - i.y) < Math.abs(a.y - i.y) ? b : a), null);
      if (!r || Math.abs(r.y - i.y) > 14) continue;
      if (c === 'desc') r.lines.push(i.s);
      else if ((c === 'inn' || c === 'out') && /^[+-]?[\d,]+(\.\d+)?$/.test(i.s)) r.amt = (c === 'out' ? -1 : 1) * num(i.s);
    }
    for (const r of rows) if (r.t && r.lines.length) palmRow(st, { t: r.t, amt: r.amt, desc: r.lines.join(' ') });
  }
  if (dates !== st.seen.length) throw new Error('We could not read every payment in this PalmPay statement, so the totals would be wrong. Please download it again and retry.');
  checkTotals(st, total(/^total money in$/i), total(/^total money out$/i));
  if (!st.wallet.length) throw new Error('This PalmPay statement has no payments in it.');
  return st;
}

function parseGtPages(pages) {
  const st = { bank: 'gtbank', acct: '', name: '', wallet: [], savings: [], seen: [] }, first = pages[0], head = findHead(pages);
  const beside = (re) => { const l = first.find((i) => re.test(i.s)); return (l && first.filter((i) => i.x > l.x + l.w && Math.abs(i.y - l.y) < 4).sort((a, b) => a.x - b.x)[0]?.s) || ''; };
  const title = first.find((i) => /^customer statement$/i.test(i.s));
  st.acct = beside(/^account no\.?$/i).replace(/\D/g, '');
  st.name = first.filter((i) => head && i.y > head.y + 4 && i.y < title.y - 4 && i.x > 300 && /[a-z]/i.test(i.s)).sort((a, b) => b.y - a.y).map((i) => i.s).join(' ');
  const bad = () => new Error('We could not read every payment in this GTBank statement, so the totals would be wrong. Please download it again and retry.');
  if (!head) throw bad();
  const empty = !num(beside(/^total debit$/i)) && !num(beside(/^total credit$/i));
  const table = readTable(pages, head);
  if (!table) throw empty ? new Error('This GTBank statement has no payments in it.') : bad();
  // The balance proves the rows in between. The printed figures prove none are missing at either end.
  const sum = (k) => table.rows.reduce((n, r) => n + r[k], 0), same = (re, v) => { const s = beside(re); return /\d/.test(s) && Math.abs(num(s) - Math.abs(v)) < 0.011; };
  if (!same(/^total debit$/i, sum('out')) || !same(/^total credit$/i, sum('inn')) || !same(/^opening balance$/i, table.open) || !same(/^closing balance$/i, table.close)) throw bad();
  for (const r of table.rows) gtRow(st, { t: r.t, inn: r.inn, out: r.out, desc: join(r.lines) });
  gtNames(st);
  // GTBank prints a person's surname first. The story greets people by the first word, so move the surname to the end.
  const w = st.name.replace(/,/g, '').split(/\s+/);
  if (w.length > 1 && !/\b(ltd|limited|ventures?|enterprises?|stores?|global|services?|company|nig|plc)\b/i.test(st.name)) st.name = [...w.slice(1), w[0]].join(' ');
  return st;
}

function parseMoniPages(pages) {
  const st = { bank: 'moniepoint', acct: '', name: '', wallet: [], savings: [], seen: [] }, first = pages[0], list = [];
  const bad = () => new Error('We could not read every payment in this Moniepoint statement, so the totals would be wrong. Please download it again and retry.');
  const beside = (re) => { const l = first.find((i) => re.test(i.s)); return (l && first.filter((i) => i.x > l.x + l.w && i.x < l.x + 250 && Math.abs(i.y - l.y) < 4).sort((a, b) => a.x - b.x)[0]?.s) || ''; };
  st.name = beside(/^(business|account) name$/i); st.acct = beside(/^account number$/i).replace(/\D/g, '');
  const head = first.find((i) => /^narration$/i.test(i.s)), kobo = (s) => Math.round((/^-/.test(s) ? -1 : 1) * num(s) * 100);
  const cols = head && [['t', /^date$/i], ['desc', /^narration$/i], ['ref', /^reference$/i], ['dr', /^debit$/i], ['cr', /^credit$/i], ['bal', /^balance$/i]].map(([k, re]) => [k, first.find((i) => re.test(i.s) && Math.abs(i.y - head.y) < 4)?.x]);
  if (!cols || cols.some((c) => c[1] === undefined)) throw bad();
  const cash = /^-?[\d,]+\.\d\d$/, colOf = (i) => { let c = ''; for (const [n, x] of cols) if (i.x >= x - 5) c = n; return c; };
  // In the summary each label takes two lines, with its amount beside them.
  const want = {};
  for (const v of first.filter((i) => i.y > head.y + 4 && cash.test(i.s))) {
    const label = first.filter((i) => i.x < v.x && i.x > v.x - 70 && Math.abs(i.y - v.y) < 7).sort((a, b) => b.y - a.y).map((i) => i.s).join(' ');
    const k = [['open', /opening/i], ['close', /closing/i], ['dr', /debit/i], ['cr', /credit/i]].find((x) => x[1].test(label))?.[0];
    if (k) want[k] = kobo(v.s);
  }
  // A page break can cut a payment in half, so lay the pages end to end as one long sheet.
  // Pages are about 703 high with text from 665 down to 35, so 640 leaves one normal line between two pages.
  const body = pages.flatMap((p, n) => p.filter((i) => n || i.y < head.y - 4).map((i) => ({ ...i, y: i.y - n * 640, c: colOf(i) }))).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = body.filter((i) => i.c === 'bal' && cash.test(i.s)).map((i) => ({ y: i.y, t: [], desc: [], ref: [], dr: [], cr: [], bal: [] }));
  // Text is centred on its amounts, so each piece belongs to the nearest row.
  let k = 0;
  for (const i of body) {
    while (k + 1 < rows.length && Math.abs(rows[k + 1].y - i.y) < Math.abs(rows[k].y - i.y)) k++;
    if (rows[k] && Math.abs(rows[k].y - i.y) < 32) rows[k][i.c]?.push(i.s); else if (i.c === 't') throw bad();
  }
  for (const r of rows) {
    const t = moniDate(r.t.join(''));
    if (!t || r.bal.length !== 1 || r.dr.length !== 1 || r.cr.length !== 1) throw bad();
    const desc = r.desc.reduce((a, b) => (!a ? b : /^\//.test(b) || /[A-Z]{2}-$/.test(a) ? a + b : `${a} ${b}`), "");
    list.push({ t, dr: kobo(r.dr[0]), cr: kobo(r.cr[0]), bal: kobo(r.bal[0]), desc, ref: r.ref.join('') });
  }
  return moniShort(st, list, want);
}

function parseOpayPages(pages) {
  const out = { bank: 'opay', acct: '', name: '', wallet: [], savings: [] }, want = { wallet: 0, savings: 0 };
  let cols = null, list = 'wallet', carry = [], last = null;
  for (const items of pages) {
    // Table heading: find where each column starts.
    for (const t of items.filter((i) => COLS[0][1].test(i.s))) {
      const row = items.filter((i) => Math.abs(i.y - t.y) < 3), c = {};
      for (const [name, re] of COLS) { const m = row.find((i) => re.test(i.s)); if (m) c[name] = m.x; }
      if (['date', 'desc', 'debit', 'credit'].every((n) => n in c)) cols = Object.entries(c).sort((a, b) => a[1] - b[1]);
    }
    const label = items.find((i) => /^account name$/i.test(i.s));
    if (label) out.name ||= items.filter((i) => Math.abs(i.x - label.x) < 4 && i.y < label.y).sort((a, b) => b.y - a.y)[0]?.s || '';
    const no = items.find((i) => /^account number$/i.test(i.s));
    if (no) out.acct ||= (items.filter((i) => Math.abs(i.x - no.x) < 4 && i.y < no.y).sort((a, b) => b.y - a.y)[0]?.s || '').replace(/\D/g, '');
    const titles = items.filter((i) => /^(wallet|savings|owealth) account$/i.test(i.s)).sort((a, b) => b.y - a.y);
    const sectionAt = (y) => { const t = titles.filter((x) => x.y > y).pop(); return t ? (/wallet/i.test(t.s) ? 'wallet' : 'savings') : list; };
    for (const i of items.filter((x) => /^(debit|credit) count$/i.test(x.s))) {
      const v = items.filter((x) => Math.abs(x.x - i.x) < 4 && x.y < i.y && i.y - x.y < 16)[0];
      want[sectionAt(i.y)] += +(v?.s.replace(/\D/g, '') || 0);
    }
    if (cols) {
      const colOf = (x) => { let c = ''; for (const [n, at] of cols) if (x >= at - 4) c = n; return c; };
      const cell = {}; for (const [n] of cols) cell[n] = [];
      for (const i of items) cell[colOf(i.x)]?.push(i);
      const rows = cell.date.filter((i) => DATE.test(i.s)).sort((a, b) => b.y - a.y).map((i) => ({ y: i.y, t: toDate(i.s), lines: [] }));
      const heads = items.filter((i) => COLS[0][1].test(i.s)).map((i) => i.y);
      const topY = rows.length ? rows[0].y : 0, endY = rows.length ? rows[rows.length - 1].y : 0;
      // Put description lines that sit close together into one block, then match each block to its row.
      const blocks = [];
      for (const i of cell.desc.sort((a, b) => b.y - a.y || a.x - b.x)) {
        const b = blocks[blocks.length - 1], prev = b?.[b.length - 1];
        if (prev && prev.y - i.y < 12) b.push(i); else blocks.push([i]);
      }
      const loose = [];
      for (const b of blocks) {
        const hi = b[0].y + 6, lo = b[b.length - 1].y - 6, r = rows.find((x) => x.y <= hi && x.y >= lo);
        if (r) r.lines.push(...b.map((i) => i.s)); else loose.push(b);
      }
      if (rows.length) {
        for (const b of loose) { // text cut off by the end of a page
          if (heads.some((y) => b[0].y > y - 4 && b[0].y < y + 100)) continue; // summary text above a table
          const text = b.map((i) => i.s);
          if (b[0].y > topY && b[0].y > 735 && last) last.d = join([last.d, ...text]);
          else if (b[b.length - 1].y < endY && b[0].y < 70) rows.tail = text;
        }
        if (carry.length) rows[0].lines.unshift(...carry);
        carry = rows.tail || [];
      }
      for (const r of rows) {
        const val = (n) => { const i = (cell[n] || []).find((x) => Math.abs(x.y - r.y) < 3); return i ? num(i.s) : 0; };
        const d = join(r.lines);
        if (r.t) out[sectionAt(r.y)].push(last = { t: r.t, d, out: val('debit'), in: val('credit') });
      }
    }
    if (titles.length) list = /wallet/i.test(titles[titles.length - 1].s) ? 'wallet' : 'savings';
  }
  for (const n of ['wallet', 'savings']) out[n] = out[n].filter((r) => r.d);
  if (!out.wallet.length) throw new Error('This OPay statement has no payments in it.');
  // The statement prints how many payments it has, so a bad read is caught here.
  if (want.wallet && Math.abs(out.wallet.length - want.wallet) > want.wallet * 0.01) throw new Error('We could not read every payment in this PDF. Please download the Excel version and try that.');
  return out;
}

export async function parsePdf(bytes, onPage) {
  let lib;
  try { lib = await import('../vendor/pdf.min.js'); } catch { throw new Error('The PDF reader could not load. Connect to the internet and refresh, or use the Excel version.'); }
  lib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.js', import.meta.url).href;
  const task = lib.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, useWorkerFetch: false, verbosity: 0 });
  try {
    let doc;
    try { doc = await task.promise; } catch (e) {
      throw new Error(e?.name === 'PasswordException' ? 'This PDF has a password, so we cannot read it. Remove the password or use an Excel copy.' : 'We could not open this PDF. It may be damaged. Download it again and retry.');
    }
    if (doc.numPages > 1500) throw new Error('This PDF is too long to be a statement for one year.');
    return parsePages(await readPages(doc, onPage));
  } finally { task.destroy(); }
}
