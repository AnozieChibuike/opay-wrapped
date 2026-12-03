// Reads an OPay PDF statement on the phone. Gives the same result as parse.js does for Excel.
import { num, toDate } from './parse.js';

const DATE = /^\d{1,2} [A-Za-z]{3} \d{4} \d{1,2}:\d{2}/;
const COLS = [['date', /^trans\.?\s*(time|date)/i], ['value', /^value date/i], ['desc', /^description/i], ['debit', /^debit\s*(\(|$)/i], ['credit', /^credit\s*(\(|$)/i], ['bal', /^balance after/i], ['chan', /^channel/i], ['ref', /^transaction ref/i]];
// "Debit Count" and "Total Credit" are summary labels, so COLS must not match them.

// Adds wrapped lines together. A line that breaks after a colon continues without a space.
const join = (lines) => lines.reduce((a, b) => (!a ? b : /:$/.test(a) ? a + b : `${a} ${b}`), '');

export async function readPages(doc, onPage = () => {}) {
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), { items } = await page.getTextContent();
    const k = 612 / (page.view[2] - page.view[0]); // measure everything on the same page width
    pages.push(items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str.trim(), x: i.transform[4] * k, y: i.transform[5] * k })));
    page.cleanup(); onPage(n, doc.numPages);
  }
  return pages;
}

export function parsePages(pages) {
  const out = { name: '', wallet: [], savings: [] }, want = { wallet: 0, savings: 0 };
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
  if (!out.wallet.length) throw new Error('We found no OPay payments in this PDF. Check that it is your OPay statement. A scanned or photographed copy will not work.');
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
      throw new Error(e?.name === 'PasswordException' ? 'This PDF has a password. Please use the Excel version.' : 'We could not open this PDF. Download it from OPay again and retry.');
    }
    if (doc.numPages > 1500) throw new Error('This PDF is too long to be an OPay statement for one year.');
    return parsePages(await readPages(doc, onPage));
  } finally { task.destroy(); }
}
