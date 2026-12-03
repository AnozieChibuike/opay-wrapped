// Kuda, PalmPay, Moniepoint and GTBank wording, turned into the same wording OPay uses, so stats.js reads all banks the same way.
export const BANKS = { opay: 'OPay', kuda: 'Kuda', palmpay: 'PalmPay', moniepoint: 'Moniepoint', gtbank: 'GTBank' };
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

const NGBANKS = /\s+(moniepoint(?: mfb)?|opay|palm ?pay|kuda(?: \w+)*|united bank for africa|uba|access bank(?: \w+)?|zenith bank(?: plc)?|first bank(?: of nigeria)?|gtbank(?: plc)?|guaranty trust bank|wema bank|alat|fcmb|first city monument bank|fidelity bank|sterling bank|polaris bank|union bank(?: of nigeria)?|ecobank(?: \w+)?|stanbic ibtc(?: bank)?|keystone bank|unity bank|providus bank|jaiz bank|fairmoney(?: \w+)*|safe haven(?: \w+)*|carbon|smartcash\b.*|momo\b.*|[\w-]+ (?:bank|mfb|microfinance bank|psb)(?: plc)?)$/i;
// fee is the part of "out" that was the bank's charge.
export function moniShortRow(st, { t, inn, out, fee, desc }) {
  const text = tidy(desc).replace(/\/(TRF|ATP|DTP)\|.*$/, '');
  const add = (d, o = out - fee) => st.wallet.push({ t, d, out: o, in: inn });
  st.seen.push({ in: inn, out });
  if (fee >= out) fee = 0;
  if (fee) add('Transfer fee | Moniepoint', fee);
  const own = (n) => { const a = words(st.name), b = words(n); return b.length > 1 && b.every((x) => a.includes(x)); };
  const net = /\b(MTN|AIRTEL|GLO|9MOBILE|ETISALAT|T2)\b/i.exec(text)?.[0].toUpperCase() || 'Moniepoint', b = BET.exec(text);
  let m;
  if (/^stamp duty/i.test(text)) return add('Stamp Duty');
  if (/^(value added tax|vat\b)/i.test(text)) return add('VAT');
  if (/^sms alert/i.test(text)) return add('SMS alert charge');
  if (/^electronic money transfer levy|^emtl/i.test(text)) return add('Electronic Money Transfer Levy');
  if (/^(reversal|reversed|refund)\b/i.test(text) && inn) return add('Payment returned');
  if (/rewards? cashout|^cashback/i.test(text) && inn) return add(`Cashback | ${text}`);
  if (/^airtime/i.test(text)) return add(`Airtime | - | ${net}`);
  if (/^data purchase/i.test(text)) return add(`Mobile Data | - | ${net}`);
  if (/^(mobile|web|pos|atm|card) (purchase|withdrawal)|^cash withdrawal/i.test(text) && out) return add('Card Payment | Moniepoint');
  if (out) {
    m = /^transfer to (.+)$/i.exec(text) || (/\*{3,}\d+$/.test(text) && /\sTO\s+(.+)$/.exec(text));
    if (m) {
      const n = m[1].replace(/\s*\*+\d+$/, ''), bank = NGBANKS.exec(n);
      return add(`Transfer to ${(bank ? n.slice(0, bank.index) : n).replace(/^MFY \/ /, "")} | ${bank?.[1] || 'Moniepoint'}`);
    }
    if (own(text)) return add(`Transfer to ${text}`);
    return add(b ? `Betting | - | ${b[0].replace(/\s/g, '').toUpperCase()}` : 'Payment (name not shown)');
  }
  m = /^transfer from (.+)$/i.exec(text) || /\s-\s+FROM\s+(.+)$/.exec(text) || /(?:^|\/)([^/:|]*[a-z][^/:|]*):\d{10}\b/i.exec(text) || /\|\s*([^|/]+)$/.exec(text) || (/\*{3,}\d+$/.test(text) && /^(.+?)\sTO\s/.exec(text));
  add(m ? `Transfer from ${tidy(m[1])} | Moniepoint` : 'Bank transfer (name not shown)');
}

// GTBank prints a date with no time, but the 30 digit bank transfer number holds one: bank code, then YYMMDDHHMMSS.
export function gtTime(t, desc) {
  for (const m of desc.matchAll(/\d{6}(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(?=\d{6})/g)) {
    const [y, mo, d, h, mi, s] = m.slice(1).map(Number), x = new Date(2000 + y, mo - 1, d, h, mi, s);
    if (mo >= 1 && mo <= 12 && h < 24 && mi < 60 && s < 60 && Math.abs(x - t) < 5 * 864e5) return { t: x };
  }
  return { t: new Date(t.getFullYear(), t.getMonth(), t.getDate(), 12), noTime: true };
}
const GTBANKS = /[-\s](OPAY|PALMPAY|PCKAPP|KUDA\w*|ACCESS|UBA|ZBN|ZENITH|FBN|FIRST ?BANK|WEMA|ALAT|FCMB|FAIRMONEY|FIDELITY|STERLING|POLARIS|UNION|ECOBANK|STANBIC|KEYSTONE|UNITY|PROVIDUS|JAIZ|SMARTCASH|MOMO|VFD|CARBON|PAYSTACK|FLUTTERWAVE)\s*-\s*|M?ONIEMFB\s*-\s*/;

// The sender's name. GTBank cuts long names into pieces ("CHIN EDU"), so use the whole spelling when it is printed elsewhere.
function gtSender(desc, owner) {
  const body = desc.replace(/^transfer between customers\s*/i, '').replace(/^(\d{12,}|via (gtworld|gtw|ussd)\b)\s*(mobile\b)?\s*-?\s*/i, '');
  const b = GTBANKS.exec(body), head = b ? body.slice(0, b.index) : body;
  const trim = (s) => tidy(s.replace(/\/.*$|AT\d{2,}_?TRF.*$|:?\s*\d{4,}.*$|\s-\s.*$/i, '')).replace(/[\s.:,-]+$/, '');
  const first = owner.toUpperCase().split(/[^A-Z]+/)[0] || 'NO OWNER';
  let name = /\bFROM:?\s+(.+)$/i.exec(head)?.[1] || '';
  if (name) name = trim(name.split(/\s+TO\s+/i)[0].split(new RegExp(`\\s+TO${first}`, 'i'))[0]);
  const from = /^transfer from|^via /i.test(body) || /^transfer between customers via/i.test(desc); // otherwise FROM is just part of a note
  if (!from || !/[a-z]{2}/i.test(name)) {
    name = b ? trim(body.slice(b.index + b[0].length)) : '';
    if (b?.[1] && name.toUpperCase().startsWith(`${b[1]}-`)) name = name.slice(b[1].length + 1); // bank printed twice
    const letters = [...name.replace(/\s/g, '')].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const whole = letters.length > 5 && new RegExp(`(^|[^A-Z])(${letters.join('\\s*')})(?![A-Z])`, 'i').exec(head)?.[2];
    if (whole) name = tidy(whole);
  }
  // The same letters as the owner's name, however they are split, are the owner.
  let left = name.toUpperCase().replace(/[^A-Z]/g, '');
  const own = owner.toUpperCase().split(/[^A-Z]+/).filter(Boolean).sort((x, y) => y.length - x.length);
  for (const w of own) left = left.replace(w, '');
  return { name: name && own.length > 1 && !left && name.replace(/[^A-Z]/gi, '').length === own.join('').length ? owner : name, bank: b?.[1] || (b ? 'MONIEMFB' : 'GTBank') };
}

export function gtRow(st, { t, inn, out, desc }) {
  desc = tidy(desc);
  const row = { ...gtTime(t, desc), d: '', out, in: inn }, b = BET.exec(desc);
  st.seen.push(row);
  let m;
  if (/^(stamp dut|electronic money transfer levy|emtl)/i.test(desc)) row.d = 'Stamp Duty';
  else if (/interest/i.test(desc.slice(0, 40)) && inn && !/transfer between|\d{20}/i.test(desc)) { st.savings.push({ ...row, d: 'GTBank interest earned' }); return; }
  else if (/^(reversal|rvsl|rev\b)/i.test(desc) && inn) row.d = 'Payment returned';
  else if (/^(sms|vat\b|commission|.{0,30}\b(charge|fee|maintenance)s?\b)/i.test(desc) && out && !/^(instant payment|transfer)/i.test(desc)) row.d = 'Transfer fee | GTBank';
  else if (/piggy\s?(vest|bank|tech)/i.test(desc)) row.d = 'Fixed save | PiggyVest'; // savings in or out
  else if (/^airtime/i.test(desc) && out) row.d = `Airtime | - | ${/\b(MTN|AIRTEL|GLO|9MOBILE|ETISALAT|T2)\b/i.exec(desc)?.[0].toUpperCase() || 'GTBank'}`;
  else if (/^(mobile )?data\b/i.test(desc) && out) row.d = `Mobile Data | - | ${/\b(MTN|AIRTEL|GLO|9MOBILE|ETISALAT|T2)\b/i.exec(desc)?.[0].toUpperCase() || 'GTBank'} | ${desc}`;
  else if (/^(pos|web|atm|card|cash withdrawal)\b/i.test(desc) && out) row.d = 'Card Payment | GTBank';
  else if (inn) { const s = gtSender(desc, st.name); row.d = s.name ? `Transfer from ${s.name} | ${s.bank}` : 'Bank transfer (name not shown)'; }
  // The note before "TO" is typed by the sender, so only the name after the bank is used.
  else if ((m = /\sTO\s+([^-]{2,40}?)\s+-\s+(.+)$/i.exec(desc))) row.d = `Transfer to ${m[2].replace(/[\s-]+$/, '')} | ${m[1].replace(/^.*\bTO\s+/i, '')}`;
  else if (b) row.d = `Betting | - | ${b[0].replace(/\s/g, '').toUpperCase()}`;
  else if ((m = /\bTO\s+(.+?)(?:\s+FROM\b.*)?$/i.exec(desc)) && /^transfer/i.test(desc)) row.d = `Transfer to ${m[1]} | GTBank`;
  else row.d = 'Payment (name not shown)';
  st.wallet.push(row);
}

// One person spelled with different gaps ("GRAC E OPRIKABO") becomes one name: the spelling used most.
export function gtNames(st) {
  const all = new Map(), part = (d) => /^(Transfer (?:to|from) )([^|]+?)( \|.*)$/.exec(d), key = (n) => n.toUpperCase().replace(/[^A-Z0-9]/g, '');
  for (const r of st.wallet) { const m = part(r.d); if (!m) continue; const c = all.get(key(m[2])) || all.set(key(m[2]), new Map()).get(key(m[2])); c.set(m[2], (c.get(m[2]) || 0) + 1); }
  for (const r of st.wallet) { const m = part(r.d); if (m) r.d = m[1] + [...all.get(key(m[2]))].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0] + m[3]; }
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
    if (!r.in || r.noTime || !/name not shown/.test(r.d)) continue;
    const s = sent.find((x) => !used.has(x) && x.acct !== r.acct && Math.abs(x.t - r.t) < 6e5 && x.out - r.in >= 0 && x.out - r.in <= 60);
    if (s) { used.add(s); r.d = `Transfer from ${out.names[0]}`; }
  }
  out.wallet.sort((a, b) => a.t - b.t);
  out.name = out.names.length > 1 ? out.names.map((n) => n.replace(/,/g, '').split(' ')[0]).slice(0, 3).join(' & ') : out.names[0] || '';
  out.dropped = dropped;
  return out;
}
