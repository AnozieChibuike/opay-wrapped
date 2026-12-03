// Turns statement rows into totals. Pure functions.
const INTERNAL = /owealth|cashbox|spend\s*&\s*save|^withdrawal and payment|safe\s*box|auto-?save|^(fixed|target)s?\b/i;
const FEE = /^(vat\b|stamp duty|.*ussd charge|.*transfer fee|electronic money transfer levy|sms )/i;
const SHOP = /\b(ltd|limited|ventures?|stores?|enterprises?|checkout|supermarket|shop|paystack|flutterwave|flw|remita|technolog\w*|services?|global|company|nig|plc|payments?|foods?|pharmacy|restaurant|university|school)\b/i;
const BETCO = /sporty|msport|betano|nairabet|bet9ja|1xbet|one_xbet|betking|betlion|paripesa|22bet|melbet/i;
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const title = (s) => s.toLowerCase().replace(/(^|[\s'-])\S/g, (c) => c.toUpperCase());
const tokens = (s) => s.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
export const dayKey = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;

export function isSelf(name, owner) {
  const b = tokens(name);
  return [].concat(owner).some((o) => { const a = tokens(o); return b.length >= 2 && b.every((x) => a.includes(x)); });
}

export function classify(row, owner, extraSelf) {
  const d = row.d, p = d.split(' | ').map(clean);
  const x = { ...row, cat: 'other', who: clean(p[0]), key: '' };
  if (INTERNAL.test(d)) x.cat = 'internal';
  else if (/returned|reversal|refund/i.test(p[0])) x.cat = 'returned';
  else if (/easemoni|loan|^repay /i.test(d)) x.cat = 'loan';
  else if (FEE.test(d)) x.cat = 'fee';
  else if (/^betting/i.test(d)) { x.cat = 'bet'; x.who = title((p[p.length - 1] || 'Other').replace(/_/g, ' ')); }
  else if (/^mobile data/i.test(d)) {
    x.cat = 'data'; x.net = p[2] || 'Other'; x.who = `${x.net} data`;
    const plan = p.slice(3).join(' ');
    const sizes = [...plan.matchAll(/(\d+(?:\.\d+)?)\s*(TB|GB|MB)/gi)];
    x.gb = sizes.length ? sizes.reduce((n, m) => n + m[1] * { TB: 1024, GB: 1, MB: 1 / 1024 }[m[2].toUpperCase()], 0) : null;
  }
  else if (/^airtime/i.test(d)) { x.cat = 'airtime'; x.net = /voucher/i.test(d) ? 'Voucher' : p[2] || 'Other'; x.who = `${x.net} airtime`; }
  else if (/card payment/i.test(d)) { x.cat = 'card'; x.who = 'Card payments'; }
  else if (/^transfer (to|from)\b/i.test(d)) {
    let n = clean(p[0].replace(/^transfer (to|from)\s*/i, ''));
    const pos = /^pos transfer\s*-?\s*/i.test(n);
    n = clean(n.replace(/^pos transfer\s*-?\s*/i, '')) || 'Unknown';
    x.key = n.toUpperCase(); x.who = title(n);
    x.cat = BETCO.test(d) || (SHOP.test(n) && /[a-z]{3,}bet\b/i.test(n)) ? (row.in ? 'betwin' : 'bet')
      : isSelf(n, owner) || extraSelf.has(x.key) ? 'self' : pos ? 'pos' : SHOP.test(n) ? 'shop' : 'person';
  }
  x.key ||= x.who.toUpperCase();
  return x;
}

const sum = (a, f) => a.reduce((n, r) => n + f(r), 0);
function group(rows, f) {
  const m = new Map();
  for (const r of rows) {
    const g = m.get(r.key) || { key: r.key, who: r.who, cat: r.cat, n: 0, amt: 0 };
    g.n++; g.amt += f(r); m.set(r.key, g);
  }
  return [...m.values()];
}
const byAmt = (a) => [...a].sort((x, y) => y.amt - x.amt || y.n - x.n);
const byN = (a) => [...a].sort((x, y) => y.n - x.n || y.amt - x.amt);

export function analyse(st, extraSelf = new Set()) {
  // A statement may touch two years; use the year with most rows.
  const years = {};
  for (const r of st.wallet) years[r.t.getFullYear()] = (years[r.t.getFullYear()] || 0) + 1;
  const year = +Object.entries(years).sort((a, b) => b[1] - a[1])[0][0];
  const inYear = (r) => r.t.getFullYear() === year;
  const rows = st.wallet.filter(inYear).map((r) => classify(r, st.names || st.name, extraSelf))
    .filter((r) => r.cat !== 'internal' && r.cat !== 'returned').sort((a, b) => a.t - b.t);
  if (!rows.length) throw new Error('This statement has no payments we can use.');
  // Money to and from the user's own accounts counts. In rankings, every spelling of their name is one entry.
  const me = (r) => r.cat === 'self' ? { ...r, key: 'SELF', who: 'You' } : r;
  const outs = rows.filter((r) => r.out), ins = rows.filter((r) => r.in);
  const pays = outs.filter((r) => r.cat !== 'fee');
  const open = pays.filter((r) => r.cat !== 'bet' && r.cat !== 'loan'); // safe to show friends
  const pick = (...c) => pays.filter((r) => c.includes(r.cat));
  const s = { year, bank: st.bank || 'opay', name: title(st.name), rows, totalOut: sum(outs, (r) => r.out), totalIn: sum(ins, (r) => r.in), nOut: pays.length, nIn: ins.length };

  s.first = st.names?.length > 1 ? s.name : s.name.split(' ')[0];
  s.accounts = st.accounts?.length > 1 ? st.accounts.map((a) => ({ ...a, in: sum(ins.filter((r) => r.acct === a.id), (r) => r.in), out: sum(outs.filter((r) => r.acct === a.id), (r) => r.out), n: pays.filter((r) => r.acct === a.id).length })) : [];
  s.months = Array.from({ length: 12 }, (_, m) => ({ out: sum(outs.filter((r) => r.t.getMonth() === m), (r) => r.out), in: sum(ins.filter((r) => r.t.getMonth() === m), (r) => r.in), n: pays.filter((r) => r.t.getMonth() === m).length }));
  s.hours = Array(24).fill(0); s.days = Array(7).fill(0);
  const timed = open.filter((r) => !r.noTime); // some banks print only a date for some payments
  for (const r of timed) s.hours[r.t.getHours()]++;
  for (const r of open) s.days[r.t.getDay()]++;
  s.late = timed.filter((r) => r.t.getHours() < 5);
  const cal = new Map();
  for (const r of pays) { const k = dayKey(r.t), c = cal.get(k) || { n: 0, amt: 0 }; c.n++; c.amt += r.out; cal.set(k, c); }
  s.cal = cal;
  const od = new Map();
  for (const r of open) { const k = dayKey(r.t), c = od.get(k) || { t: r.t, n: 0, amt: 0 }; c.n++; c.amt += r.out; od.set(k, c); }
  s.peak = [...od.values()].sort((a, b) => b.n - a.n)[0];

  // Longest run of days with no payment, inside the dates the statement covers.
  const noon = (t) => new Date(t.getFullYear(), t.getMonth(), t.getDate(), 12);
  let run = 0; s.streak = { n: 0 }; s.spanDays = 0;
  for (let t = noon(rows[0].t), end = noon(rows[rows.length - 1].t); t <= end; t.setDate(t.getDate() + 1)) {
    s.spanDays++;
    run = cal.has(dayKey(t)) ? 0 : run + 1;
    if (run > s.streak.n) s.streak = { n: run, end: new Date(t) };
  }
  s.activeDays = cal.size;

  const sent = group(pick('person', 'pos', 'shop', 'self').map(me), (r) => r.out);
  s.topTimes = byN(sent).slice(0, 5); s.topSent = byAmt(sent).slice(0, 5);
  s.people = new Set(pick('person').map((r) => r.key)).size;
  s.givers = byAmt(group(ins.filter((r) => r.cat === 'person' || r.cat === 'self').map(me), (r) => r.in)).slice(0, 5);
  s.nGivers = new Set(ins.filter((r) => r.cat === 'person').map((r) => r.key)).size;
  s.pos = byN(group(pick('pos', 'shop'), (r) => r.out)).slice(0, 5);
  s.posN = pick('pos', 'shop').length; s.posAmt = sum(pick('pos', 'shop'), (r) => r.out);
  s.biggest = [...open].sort((a, b) => b.out - a.out).slice(0, 5).map(me);

  const net = (list) => byN(group(list.map((r) => ({ ...r, key: r.net, who: r.net })), (r) => r.out));
  const data = pick('data'), air = pick('airtime');
  s.data = { n: data.length, amt: sum(data, (r) => r.out), gb: sum(data, (r) => r.gb || 0), unknown: data.filter((r) => r.gb === null).length, known: sum(data.filter((r) => r.gb !== null), (r) => r.out), nets: net(data) };
  s.air = { n: air.length, amt: sum(air, (r) => r.out), nets: net(air) };
  const fees = outs.filter((r) => r.cat === 'fee');
  s.fees = { amt: sum(fees, (r) => r.out), n: fees.length, list: byAmt(group(fees, (r) => r.out)) };
  s.interest = sum(st.savings.filter((r) => inYear(r) && /interest/i.test(r.d)), (r) => r.in);
  const self = rows.filter((r) => r.cat === 'self');
  s.self = { in: sum(self, (r) => r.in), out: sum(self, (r) => r.out), nIn: self.filter((r) => r.in).length, nOut: self.filter((r) => r.out).length };
  const bet = pick('bet'), win = ins.filter((r) => r.cat === 'betwin');
  s.bet = { n: bet.length, amt: sum(bet, (r) => r.out), top: byAmt(group(bet, (r) => r.out)).slice(0, 5), plats: new Set(bet.map((r) => r.key)).size, won: sum(win, (r) => r.in) };
  const loan = rows.filter((r) => r.cat === 'loan');
  s.loan = { in: sum(loan, (r) => r.in), out: sum(loan, (r) => r.out), n: loan.filter((r) => r.in).length };

  const evening = sum(timed.filter((r) => r.t.getHours() >= 18 && r.t.getHours() < 22), () => 1);
  const n = Math.max(timed.length, 1);
  s.persona = [
    ['The Evening Baller', 'Most of your action happens when the sun goes down.', evening / n / 0.45],
    ['The Midnight Mover', 'Other people sleep. You send.', s.late.length / n / 0.10],
    ['The Data Destroyer', 'You finish data the way others finish rice.', s.data.n / 130],
    ['The Chief Sprayer', 'Your money has met a lot of people.', s.people / 250],
    ['The Street Regular', 'Every POS and shop knows your face.', s.posN / 400],
    ['The Quiet Saver', 'You know how to leave your money alone.', s.streak.n / 30],
  ].sort((a, b) => b[2] - a[2])[0];
  s.badges = [
    s.data.n >= 100 && ['Data Destroyer', `${s.data.n} data buys`],
    s.late.length >= 30 && ['Night Owl', `${s.late.length} payments after midnight`],
    s.peak?.n >= 15 && ['Tired Thumb', `${s.peak.n} payments in one day`],
    s.people >= 100 && ['Know Everybody', `Sent to ${s.people} people`],
    s.posN >= 100 && ['Street Regular', `${s.posN} POS and shop visits`],
    s.streak.n >= 5 && ['Closed Wallet', `${s.streak.n} days with no payment`],
    s.nGivers >= 30 && ['Well Loved', `${s.nGivers} people sent you money`],
    s.interest > 0 && s.fees.amt > s.interest && ['Fees Won', 'Paid more fees than you earned'],
    s.nOut >= 1000 && ['Thousand Club', `${s.nOut.toLocaleString()} payments`],
  ].filter(Boolean);
  return s;
}
