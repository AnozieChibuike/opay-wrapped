// Every slide is plain data, so the screen and the saved image always match.
const MN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MF = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DN = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export const SHAWARMA = 3500;
export const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? 'AM' : 'PM'}`;
export const dateLabel = (t) => `${t.getDate()} ${MN[t.getMonth()]}`;
const count = (n) => n.toLocaleString('en-NG');

export function money(n, hide, short) {
  if (hide) return '₦•••••';
  if (short && n >= 1e6) return `₦${(n / 1e6).toFixed(2)}M`;
  const d = n < 1000 && n % 1 ? 2 : 0;
  return '₦' + n.toLocaleString('en-NG', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function namer(mode) {
  const ids = new Map();
  return (g) => {
    const biz = g.cat === 'shop' || g.cat === 'bet' || !['person', 'pos', 'self'].includes(g.cat);
    if (g.cat === 'self' && (mode === 'hide' || g.key === 'SELF')) return 'You';
    if (mode === 'hide') {
      if (!ids.has(g.key)) ids.set(g.key, ids.size + 1);
      return `${g.cat === 'person' ? 'Person' : g.cat === 'pos' ? 'POS' : 'Place'} ${ids.get(g.key)}`;
    }
    if (mode === 'first' && !biz) return g.who.split(' ')[0] + (g.cat === 'pos' ? ' POS' : '');
    return g.who;
  };
}

const times = (n) => `${count(n)} ${n === 1 ? 'time' : 'times'}`;
const maxAt = (a) => a.indexOf(Math.max(...a));
const bars = (vals, labels) => { const hot = maxAt(vals); return vals.map((v, i) => ({ v, l: labels[i], hot: i === hot })); };

export function buildSlides(s, { hide, names }) {
  const m = (n, short) => money(n, hide, short), nm = namer(names);
  const first = names === 'hide' ? 'Friend' : s.first || 'Friend';
  const out = [];
  const add = (cond, slide) => { if (cond) out.push(slide); };
  const list = (a, f) => a.map((g, i) => ({ l: `${i + 1}. ${nm(g)}`, v: f(g) }));

  add(true, { id: 'intro', kicker: `For ${first}`, hero: `Your ${s.year} is ready`, body: `${count(s.nOut)} payments. ${count(s.activeDays)} days of spending. Let's see where the money went.` });
  add(true, { id: 'total', kicker: 'You sent out', hero: m(s.totalOut, 1), body: 'Your app worked harder than a Lagos bus conductor. Money you sent to your own accounts is counted too.',
    rows: [{ l: 'Came in', v: m(s.totalIn) }, { l: 'Went out', v: m(s.totalOut) }, { l: 'Payments out', v: count(s.nOut) }, { l: 'Days you spent', v: `${s.activeDays} of ${s.spanDays}` }] });
  const busy = [...s.accounts].sort((a, b) => b.n - a.n);
  add(busy.length, { id: 'accounts', kicker: 'Your accounts', hero: busy[0]?.label, body: `This one did the most work, with ${count(busy[0]?.n || 0)} payments. Money moved between your accounts is counted.`, rows: [{ l: 'Account', a: 'In', v: 'Out' }, ...busy.map((a) => ({ l: a.label, a: m(a.in), v: m(a.out) }))] });
  const mo = s.months.map((x) => x.out), hi = maxAt(mo);
  add(true, { id: 'month', kicker: 'Your biggest month', hero: MF[hi], body: `${MF[hi]} had you moving like a Bureau De Change. ${m(mo[hi])} went out in ${count(s.months[hi].n)} payments.`, chart: bars(mo, MN.map((x) => x[0])) });
  const used = s.months.map((x, k) => ({ ...x, k })).filter((x) => x.in || x.out);
  add(used.length, { id: 'months', kicker: 'Month by month', hero: 'In and out', body: '', rows: [{ l: 'Month', a: 'In', v: 'Out' }, ...used.map((x) => ({ l: MN[x.k], a: m(x.in), v: m(x.out) }))] });
  if (s.peak) out.push({ id: 'peak', kicker: 'Your wildest day', hero: dateLabel(s.peak.t), body: `${times(s.peak.n).replace(/times?/, s.peak.n === 1 ? 'payment' : 'payments')} in 24 hours. That was cardio for your PIN.`, rows: [{ l: 'Payments', v: count(s.peak.n) }, { l: 'Spent', v: m(s.peak.amt) }] });
  const hh = maxAt(s.hours), seg = s.hours.map((v, i) => ({ v, l: i % 6 ? '' : hourLabel(i), hot: i === hh }));
  add(Math.max(...s.hours) > 0, { id: 'clock', kicker: 'Your peak hour', hero: hourLabel(hh), body: s.late.length ? `Plus ${times(s.late.length).replace(/times?/, 'payments')} between midnight and 5AM. What was going on?` : 'And nothing after midnight. Very responsible.', chart: seg });
  const dd = maxAt(s.days);
  add(Math.max(...s.days) > 0, { id: 'weekday', kicker: 'Your spending day', hero: DN[dd], body: `${count(s.days[dd])} payments happened on a ${DN[dd]}.`, chart: bars(s.days, DN.map((d) => d.slice(0, 3))) });
  if (s.topTimes[0]) add(true, { id: 'rideordie', kicker: 'Your ride or die', hero: nm(s.topTimes[0]), body: s.topTimes[0].cat === 'self' ? `You paid yourself ${times(s.topTimes[0].n)}. Self-love is the best love.` : s.topTimes[0].cat === 'person' ? `You paid them ${times(s.topTimes[0].n)}. Is it love or is it debt?` : `You paid them ${times(s.topTimes[0].n)}. You don't even need to ask for the account number.`, sub: 'Top 5 by number of payments', rows: list(s.topTimes, (g) => times(g.n)) });
  if (s.topSent[0]) add(true, { id: 'topsent', kicker: 'Where the money went', hero: nm(s.topSent[0]), body: s.topSent[0].cat === 'self' ? `You got the most from you: ${m(s.topSent[0].amt)}. Charity begins at home.` : `They got the most from you: ${m(s.topSent[0].amt)}.`, sub: 'Top 5 by amount sent', rows: list(s.topSent, (g) => m(g.amt)) });
  if (s.givers[0]) add(true, { id: 'givers', kicker: s.givers[0].cat === 'self' ? 'You are your own sponsor' : 'Your top benefactor', hero: nm(s.givers[0]), body: s.givers[0].cat === 'self' ? `You sent yourself money ${times(s.givers[0].n)}. Nobody funds you like you.${s.nGivers ? ` ${count(s.nGivers)} other ${s.nGivers === 1 ? 'person' : 'people'} also came through for you.` : ''}` : `They sent you money ${times(s.givers[0].n)}. In all, ${count(s.nGivers)} ${s.nGivers === 1 ? 'person' : 'people'} came through for you.`, sub: 'Top 5 by amount received', rows: list(s.givers, (g) => m(g.amt)) });
  if (s.pos[0]) add(true, { id: 'pos', kicker: 'POS and shops', hero: times(s.posN).replace('times', 'visits').replace('time', 'visit'), body: `${m(s.posAmt)} went to POS agents and shops. ${nm(s.pos[0])} saw you most.`, sub: 'Top 5 by visits', rows: list(s.pos, (g) => times(g.n)) });
  if (s.biggest[0]) add(true, { id: 'biggest', kicker: 'Your biggest single payment', hero: m(s.biggest[0].out, 1), body: `One tap on ${dateLabel(s.biggest[0].t)} and it was gone. No hesitation.`, sub: 'Top 5 single payments', rows: s.biggest.map((g, i) => ({ l: `${i + 1}. ${nm(g)}`, v: m(g.out) })) });
  const gb = s.data.gb >= 100 ? Math.round(s.data.gb) : +s.data.gb.toFixed(1);
  add(s.data.n, { id: 'data', kicker: 'Data you bought', hero: s.data.gb ? `${gb}GB` : times(s.data.n), body: `You bought data ${times(s.data.n)}. Your network owes you a Christmas hamper.${s.data.unknown ? ` ${s.data.unknown} plans did not show a size, so the real total is higher.` : ''}`,
    rows: [{ l: 'Spent on data', v: m(s.data.amt) }, ...(s.data.gb ? [{ l: 'Price per GB', v: m(Math.round(s.data.known / s.data.gb)) }] : []), ...s.data.nets.slice(0, 3).map((g) => ({ l: g.who, v: times(g.n) }))] });
  add(s.air.n, { id: 'airtime', kicker: 'Airtime', hero: times(s.air.n), body: `You loaded ${m(s.air.amt)} of airtime. Somebody likes to talk.`, rows: s.air.nets.slice(0, 5).map((g) => ({ l: g.who, v: times(g.n) })) });
  add(s.fees.amt || s.interest, { id: 'fees', kicker: 'Fees against interest', hero: m(s.fees.amt), body: s.fees.amt > s.interest ? `You paid this in fees. Your savings gave you ${m(s.interest)} back. Character development.` : `You paid this in fees, but your savings gave you ${m(s.interest)}. You won.`, rows: [...s.fees.list.slice(0, 4).map((g) => ({ l: g.who, v: m(g.amt) })), { l: 'Interest earned', v: m(s.interest) }] });
  add(s.self.in || s.self.out, { id: 'self', kicker: 'Me, myself and I', hero: m(s.self.in + s.self.out, 1), body: 'This is money you moved between your own accounts. It is part of your totals.', rows: [{ l: `Received (${times(s.self.nIn)})`, v: m(s.self.in) }, { l: `Sent (${times(s.self.nOut)})`, v: m(s.self.out) }] });
  add(s.totalOut >= SHAWARMA, { id: 'swap', kicker: 'In shawarma money', hero: hide ? '•••••' : count(Math.floor(s.totalOut / SHAWARMA)), body: `That is how many shawarmas your spending could buy, at ₦${count(SHAWARMA)} each.`, rows: hide ? [] : [{ l: 'From data alone', v: count(Math.floor(s.data.amt / SHAWARMA)) }, { l: 'From fees alone', v: count(Math.floor(s.fees.amt / SHAWARMA)) }] });
  add(s.streak.n >= 2, { id: 'streak', kicker: 'Longest break', hero: `${s.streak.n} days`, body: s.streak.n >= 2 ? `You made no payments for ${s.streak.n} days, ending ${dateLabel(s.streak.end)}. Peace or sapa?` : '' });
  add(s.bet.n, { id: 'bet', private: true, kicker: 'The trenches', hero: m(s.bet.amt, 1), body: `${times(s.bet.n).replace(/times?/, s.bet.n === 1 ? 'deposit' : 'deposits')} on ${s.bet.plats} betting ${s.bet.plats === 1 ? 'site' : 'sites'}.${s.bet.plats > 3 ? ' That is portfolio diversification.' : ''}`, sub: 'Top 5 by amount', rows: [...list(s.bet.top, (g) => m(g.amt)), ...(s.bet.won ? [{ l: 'Payouts we could spot', v: m(s.bet.won) }] : [])] });
  add(s.loan.in || s.loan.out, { id: 'loan', private: true, kicker: 'Loans', hero: m(s.loan.out, 1), body: 'This is what you paid back on loans this year.', rows: [{ l: 'Borrowed', v: m(s.loan.in) }, { l: 'Paid back', v: m(s.loan.out) }] });
  add(s.badges.length, { id: 'badges', kicker: 'Badges you earned', hero: `${s.badges.length} ${s.badges.length === 1 ? 'badge' : 'badges'}`, body: '', rows: s.badges.map(([l, v]) => ({ l, v })) });
  return out;
}

// The final card. `on` is the set of facts the user chose.
export function cardFacts(s, opts) {
  const m = (n) => money(n, opts.hide, 1), nm = namer(opts.names);
  return [
    ['payments', 'Payments', count(s.nOut), true],
    ['sent', 'Sent out', m(s.totalOut), true],
    ['got', 'Came in', m(s.totalIn), false],
    ['one', 'Ride or die', s.topTimes[0] && (s.topTimes[0].cat === 'self' ? 'Myself' : nm(s.topTimes[0])), true],
    ['giver', 'Top benefactor', s.givers[0] && (s.givers[0].cat === 'self' ? 'My own sponsor' : nm(s.givers[0])), false],
    ['posv', 'Top POS or shop', s.pos[0] && nm(s.pos[0]), false],
    ['hour', 'Peak hour', Math.max(...s.hours) > 0 ? hourLabel(maxAt(s.hours)) : null, true],
    ['gb', 'Data bought', s.data.gb ? `${Math.round(s.data.gb)}GB` : null, true],
    ['buys', 'Data purchases', s.data.n ? count(s.data.n) : null, false],
    ['peak', 'Wildest day', s.peak && `${s.peak.n} payments`, true],
    ['ppl', 'People paid', count(s.people), false],
    ['fees', 'Fees paid', m(s.fees.amt), false],
    ['bet', 'Betting deposits', s.bet.n ? count(s.bet.n) : null, false, true],
    ['loan', 'Loans paid back', s.loan.out ? m(s.loan.out) : null, false, true],
  ].filter((f) => f[2]).map(([id, l, v, def, priv]) => ({ id, l, v, def, priv }));
}
export const buildCard = (s, opts, on) => ({ id: 'card', kicker: opts.names === 'hide' ? 'This year, I was' : `${s.first || 'Friend'}, you are`, hero: s.persona[0], body: s.persona[1], rows: cardFacts(s, opts).filter((f) => on.has(f.id)), barcode: true });
