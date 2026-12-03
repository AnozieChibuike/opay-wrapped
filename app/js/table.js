// Reads a PDF statement table for any bank: finds the headings, reads each dated row, then proves the rows with the running balance.
// It knows nothing about a bank's wording. banks.js does that part.
import { num, toDate } from './parse.js';

const HEAD = [['date', /^(trans(action)?\.?\s*)?date(\/time)?$/i], ['out', /^(debits?|withdrawals?|money out)(\s*\(.*\))?$/i], ['inn', /^(credits?|deposits?|lodge?ments?|money in)(\s*\(.*\))?$/i], ['bal', /^(running )?balance(\s*\(.*\))?$/i], ['desc', /^(remarks?|narrations?|descriptions?|details|transaction details?|particulars)$/i]];
const MONEY = /^[₦N]?\s*-?[\d,]*\.\d\d$/; // GTBank prints 73 kobo as .73
const signed = (s) => (/-/.test(s) ? -1 : 1) * num(s.replace(/[N-]/g, ''));
export const tableDate = (s) => {
  const m = /^(\d\d)\/(\d\d)\/(\d{4}|\d\d)$/.exec(s);
  return m ? (+m[2] >= 1 && +m[2] <= 12 && +m[1] <= 31 ? new Date(m[3].length === 2 ? 2000 + +m[3] : +m[3], m[2] - 1, +m[1]) : null) : toDate(s.replace(/-/g, ' '));
};

// Finds the row of headings. Every heading is kept, so text in a column we do not need cannot leak into one we do.
export function findHead(pages) {
  for (const [page, items] of pages.entries()) {
    for (const d of items.filter((i) => HEAD[0][1].test(i.s))) {
      const row = items.filter((i) => Math.abs(i.y - d.y) < 4).sort((a, b) => a.x - b.x);
      const cols = row.map((i) => ({ x: i.x, end: i.x + i.w, name: HEAD.find(([n, re]) => re.test(i.s) && (n !== 'date' || i === d))?.[0] || '' }));
      if (HEAD.every(([n]) => cols.filter((c) => c.name === n).length === 1)) return { page, y: d.y, cols };
    }
  }
  return null;
}

// Returns rows in printed order, or null when the table cannot be read and proven.
export function readTable(pages, head = findHead(pages)) {
  if (!head) return null;
  const { cols } = head, bare = (s) => s.replace(/\d+/g, ''), seen = new Map();
  // Page footers are lines near the bottom that show up on most pages.
  const foot = (i, p) => i.y < p.h * 0.08;
  for (const p of pages) for (const k of new Set(p.filter((i) => foot(i, p)).map((i) => bare(i.s)))) seen.set(k, (seen.get(k) || 0) + 1);
  const isFoot = (i, p) => foot(i, p) && pages.length > 2 && seen.get(bare(i.s)) >= pages.length * 0.6;
  const colOf = (i) => {
    if (MONEY.test(i.s)) { const c = cols.find((k) => ['inn', 'out', 'bal'].includes(k.name) && i.x < k.end + 2 && i.x + i.w > k.x - 2); if (c) return c.name; }
    return cols.filter((c) => i.x >= c.x - 4).pop()?.name || '';
  };
  const rows = []; let cur = null;
  for (const [n, p] of pages.entries()) {
    if (n < head.page) continue;
    const again = n > head.page && findHead([p]);
    const top = n === head.page ? head.y - 3 : again ? again.y - 3 : Infinity;
    const body = p.filter((i) => i.y < top && !isFoot(i, p)).map((i) => ({ ...i, c: colOf(i) })).sort((a, b) => b.y - a.y || a.x - b.x);
    const starts = body.filter((i) => i.c === 'date' && tableDate(i.s));
    for (const i of body) { // a row with no amount can still own text on the next page
      const st = starts.filter((s) => s.y >= i.y - 2).pop();
      if (st && st.row === undefined) { st.row = rows.length; rows.push(cur = { t: tableDate(st.s), inn: 0, out: 0, bal: null, lines: [] }); }
      if (!cur) continue;
      if (i.c === 'desc') cur.lines.push(i.s);
      else if ((i.c === 'inn' || i.c === 'out' || i.c === 'bal') && MONEY.test(i.s)) {
        if (i.c === 'bal' ? cur.bal !== null : cur[i.c]) return null; // two amounts in one cell
        cur[i.c] = signed(i.s);
      }
    }
  }
  if (!rows.length || rows.some((r) => r.bal === null)) return null;
  const proven = (a) => a.every((r, k) => !k || Math.abs(a[k - 1].bal + r.inn - r.out - r.bal) < 0.011);
  const order = proven(rows) ? rows : proven([...rows].reverse()) ? [...rows].reverse() : null; // some banks print newest first
  return order && { rows: order, open: order[0].bal - order[0].inn + order[0].out, close: order[order.length - 1].bal };
}
