// Kuda, PalmPay and Moniepoint wording, turned into the same wording OPay uses, so stats.js reads all banks the same way.
export const BANKS = { opay: 'OPay', kuda: 'Kuda', palmpay: 'PalmPay', moniepoint: 'Moniepoint' };
const BET = /sporty ?bet|msport|betano|nairabet|bet9ja|1xbet|betking|betlion|paripesa|22bet|melbet|accessbet|livescore ?bet/i;
const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// Kuda dates look like 14/01/26 03:36:22 (day first).
export function kudaDate(s) {
  const m = /^(\d\d)\/(\d\d)\/(\d\d)\s+(\d\d):(\d\d):(\d\d)/.exec(tidy(s));
  return m && +m[2] >= 1 && +m[2] <= 12 && +m[1] <= 31 ? new Date(2000 + +m[3], m[2] - 1, +m[1], +m[4], +m[5], +m[6]) : null;
}
// PalmPay dates look like 12/01/2026 02:38:47 PM (month first).
export function palmDate(s) {
  const m = /^(\d\d)\/(\d\d)\/(\d{4})\s+(\d\d):(\d\d):(\d\d)\s*([AP])M/i.exec(tidy(s));
  return m && +m[1] >= 1 && +m[1] <= 12 && +m[2] <= 31 ? new Date(+m[3], m[1] - 1, +m[2], (+m[4] % 12) + (/p/i.test(m[7]) ? 12 : 0), +m[5], +m[6]) : null;
}

export function kudaRow(st, { t, inn, out, cat, who, desc }) {
  cat = tidy(cat); desc = tidy(desc);
  const p = tidy(who).split('/').map(tidy), row = { t, d: '', out, in: inn };
  let name = /^(trf|cbn)$/i.test(p[0]) ? p[2] || p[0] : p[0];
  if (/interest/i.test(cat)) { st.savings.push({ ...row, d: 'Kuda interest earned' }); st.seen.push(row); return; }
  if (/stamp duty/i.test(desc)) row.d = 'Stamp Duty';
  else if (/revers|refund/i.test(`${cat} ${desc}`)) row.d = 'Payment returned';
  else if (/\b(fee|charge|vat|levy)\b/i.test(cat)) row.d = `Transfer fee | ${desc}`;
  else if (/fixed|\bsave|savings|pocket|spend\s*\+?\s*save/i.test(cat)) row.d = `Fixed save | ${desc}`;
  else if (/loan|overdraft/i.test(cat)) row.d = 'Kuda loan';
  else if (/airtime/i.test(`${cat} ${desc}`) && out) row.d = `Airtime | - | Kuda`;
  else if (/bill/i.test(cat)) {
    const b = BET.exec(desc);
    row.d = b ? `Betting | - | ${b[0].replace(/\s/g, '').toUpperCase()}` : /\d\s*(gb|mb|tb)\b/i.test(desc) ? `Mobile Data | - | Kuda | ${desc}` : `Bill: ${desc.replace(/\s*purchase$/i, '')}`;
  }
  else if (/card|\bpos\b|\batm\b/i.test(cat)) row.d = `Card Payment | ${name || desc}`;
  else if (/transfer/i.test(cat) || name) {
    const from = /^transfer from (.+)/i.exec(desc), b = BET.exec(desc);
    if (!name) name = from ? from[1] : b ? b[0] : '';
    if (!name) row.d = inn ? 'Bank transfer (name not shown)' : 'Payment (name not shown)';
    // Only money coming in uses the note, because betting sites put their name there.
    else row.d = inn ? `Transfer from ${name} | ${p[2] || 'Kuda'} | ${desc}` : `Transfer to ${name} | ${p[2] || 'Kuda'}`;
  }
  else row.d = tidy(`${cat} ${desc}`) || 'Other';
  st.wallet.push(row); st.seen.push(row);
}

export function palmRow(st, { t, amt, desc }) {
  desc = tidy(desc);
  const row = { t, d: desc, out: amt < 0 ? -amt : 0, in: amt > 0 ? amt : 0 };
  st.seen.push(row);
  if (/interest/i.test(desc) && row.in) { st.savings.push({ ...row, d: 'CashBox interest earned' }); return; }
  let m;
  if (/refund|revers/i.test(desc)) row.d = `Payment returned | ${desc}`;
  else if (/disbursement/i.test(desc)) row.d = `Loan received | ${desc}`;
  else if (/repayment|auto deduct|flexi\b/i.test(desc)) row.d = `Loan repayment | ${desc}`;
  else if (/^electronic money transfer levy/i.test(desc)) row.d = 'Electronic Money Transfer Levy';
  else if (/free airtime|cashback|bonus/i.test(desc)) row.d = `Cashback | ${desc}`;
  else if (/airtime/i.test(desc)) row.d = `Airtime | - | PalmPay`;
  else if (/data bundle|buy data/i.test(desc)) row.d = `Mobile Data | - | PalmPay | ${desc}`;
  else if (/^betting/i.test(desc)) row.d = `Betting | - | ${BET.exec(desc)?.[0].toUpperCase() || 'Site not shown'}`;
  else if ((m = /^send\s*(?:to|-)\s*(.+)/i.exec(desc))) row.d = `Transfer to ${m[1]} | PalmPay`;
  else if ((m = /^received from\s*(.+)/i.exec(desc))) row.d = `Transfer from ${m[1].replace(/\/.*$/, '')} | PalmPay`;
  else if (/^interbank transfer/i.test(desc)) row.d = 'Bank transfer (name not shown)';
  st.wallet.push(row);
}

// Moniepoint dates are day first (26/11/2026), year first (2026-11-26) or an Excel day number. Anything else is not guessed.
export function moniDate(s) {
  s = tidy(s);
  if (/^\d{5}(\.\d+)?$/.test(s)) { const u = new Date(Math.round((s - 25569) * 86400) * 1000); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds()); }
  const m = /^(\d{1,4})[/-](\d{1,2})[/-](\d{1,4})(?:[T, ]+(\d{1,2}):(\d\d)(?::(\d\d))?(?:\.\d+)?\s*(AM|PM)?)?/i.exec(s);
  if (!m) return null;
  const [y, d] = m[1].length === 4 ? [m[1], m[3]] : [m[3], m[1]];
  if (y.length !== 4 || d.length > 2 || +m[2] < 1 || +m[2] > 12 || +d < 1 || +d > 31) return null;
  const h = m[7] ? (+m[4] % 12) + (/p/i.test(m[7]) ? 12 : 0) : +(m[4] || 0);
  return new Date(+y, m[2] - 1, +d, h, +(m[5] || 0), +(m[6] || 0));
}

// Returns false when the amounts do not match the balance change, so the caller can stop.
export function moniRow(st, { t, type, amt, dr, cr, before, after, fee, to, toBank, from, fromBank, desc }) {
  const near = (a, b) => Math.abs(a - b) < 0.011, delta = after - before;
  if (!dr && !cr && near(delta, 0)) return true; // failed or pending, no money moved
  if (!near(delta, cr - dr) && !near(delta, cr - dr - fee)) return false;
  const inn = delta > 0, row = { t, d: '', out: 0, in: 0 };
  let cost = 0, value = Math.abs(delta);
  if (fee && near(delta, inn ? amt - fee : -amt - fee)) { cost = fee; value = amt; }
  else if (fee && near(delta, cr - dr - fee)) { cost = fee; value = inn ? cr : dr; }
  row[inn ? 'in' : 'out'] = value;
  st.seen.push({ in: cr, out: dr });
  if (cost) st.wallet.push({ t, d: 'Transfer fee | Moniepoint', out: cost, in: 0 });
  type = tidy(type).replace(/_/g, ' '); desc = tidy(desc);
  const name = tidy(inn ? from : to), bank = tidy(inn ? fromBank : toBank) || 'Moniepoint', named = /[a-z]{2}/i.test(name), b = BET.exec(`${name} ${desc}`);
  if (/interest/i.test(type)) { st.savings.push({ ...row, d: 'Moniepoint interest earned' }); return true; }
  if (/revers|refund/i.test(type) && inn) row.d = 'Payment returned';
  else if (/stamp duty/i.test(type)) row.d = 'Stamp Duty';
  else if (/\b(fee|charge|vat|levy)s?\b/i.test(type)) row.d = 'Transfer fee | Moniepoint';
  else if (/loan|overdraft/i.test(type)) row.d = 'Moniepoint loan';
  else if (/saving|\bsave|fixed/i.test(type)) row.d = 'Fixed save | Moniepoint';
  else if (/airtime/i.test(type)) row.d = 'Airtime | - | Moniepoint';
  else if (/\bdata\b/i.test(type)) row.d = `Mobile Data | - | Moniepoint | ${desc}`;
  else if (/bet/i.test(type) || (b && !inn)) row.d = `Betting | - | ${b ? b[0].replace(/\s/g, '').toUpperCase() : 'Site not shown'}`;
  else if (/purchase|card|\bpos\b|\batm\b|withdraw/i.test(type)) row.d = inn ? 'Card customer payment' : `Card Payment | ${named ? name : 'Moniepoint'}`;
  else if (/bill|electric|\btv\b|cable/i.test(type)) row.d = `Bill: ${desc || 'Moniepoint'}`;
  else if (named) row.d = `Transfer ${inn ? 'from' : 'to'} ${name} | ${bank}`;
  else row.d = inn ? 'Bank transfer (name not shown)' : 'Payment (name not shown)';
  st.wallet.push(row);
  return true;
}

// Stops a wrap when the payments do not add up to the totals the bank printed.
export function checkTotals(st, wantIn, wantOut) {
  const sum = (k) => st.seen.reduce((n, r) => n + r[k], 0), off = (a, b) => b > 0 && Math.abs(a - b) > Math.max(1, b * 0.01);
  if (off(sum('in'), wantIn) || off(sum('out'), wantOut)) throw new Error(`We could not read every payment in this ${BANKS[st.bank]} statement, so the totals would be wrong. Please download it again and retry.`);
}

const words = (s) => s.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
const span = (st) => st.wallet.reduce((a, r) => [Math.min(a[0], +r.t), Math.max(a[1], +r.t)], [Infinity, -Infinity]);
export const period = (st) => span(st).map((x) => new Date(x));

// Joins several statements into one. Payments that appear in two files of the same account count once.
export function combine(list) {
  const accts = new Map();
  for (const st of list) {
    const id = `${st.bank}|${st.acct || st.name.toUpperCase()}`;
    (accts.get(id) || accts.set(id, []).get(id)).push(st);
  }
  const out = { bank: 'joint', name: '', names: [], accounts: [], wallet: [], savings: [] };
  let dropped = 0;
  for (const [id, sts] of accts) {
    const { bank, acct } = sts[0], twin = [...accts.keys()].filter((k) => k.startsWith(`${bank}|`)).length > 1;
    out.accounts.push({ id, label: BANKS[bank] + (twin && acct ? ` ${acct.slice(-4)}` : twin ? ` (${sts[0].name.split(' ')[0]})` : '') });
    for (const n of sts.map((s) => s.name).filter(Boolean)) if (!out.names.some((x) => words(x).sort().join() === words(n).sort().join())) out.names.push(n);
    for (const part of ['wallet', 'savings']) {
      const have = new Map();
      for (const st of sts) {
        const now = new Map();
        for (const r of st[part]) {
          const k = `${+r.t}|${r.out}|${r.in}|${r.d.replace(/\s+/g, '').toUpperCase()}`, n = (now.get(k) || 0) + 1;
          now.set(k, n);
          if (n > (have.get(k) || 0)) { have.set(k, n); out[part].push({ ...r, acct: id }); } else dropped++;
        }
      }
    }
  }
  // A transfer with no sender name is our own money if another of these accounts sent that amount to its owner at that time.
  const mine = (d) => { const m = /^transfer to ([^|]+)/i.exec(d); return m && out.names.some((o) => { const a = words(o), b = words(m[1]); return b.length > 1 && b.every((x) => a.includes(x)); }); };
  const sent = out.wallet.filter((r) => r.out && mine(r.d)), used = new Set();
  for (const r of out.wallet) {
    if (!r.in || !/name not shown/.test(r.d)) continue;
    const s = sent.find((x) => !used.has(x) && x.acct !== r.acct && Math.abs(x.t - r.t) < 6e5 && x.out - r.in >= 0 && x.out - r.in <= 60);
    if (s) { used.add(s); r.d = `Transfer from ${out.names[0]}`; }
  }
  out.wallet.sort((a, b) => a.t - b.t);
  out.name = out.names.length > 1 ? out.names.map((n) => n.replace(/,/g, '').split(' ')[0]).slice(0, 3).join(' & ') : out.names[0] || '';
  out.dropped = dropped;
  return out;
}
