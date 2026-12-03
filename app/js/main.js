import { parseStatement } from './parse.js';
import { parsePdf } from './pdf.js';
import { BANKS, combine, period } from './banks.js';
import { analyse, dayKey } from './stats.js';
import { buildSlides, buildCard, cardFacts, money, namer, dateLabel } from './slides.js';
import { drawCard, PAL } from './card.js';
import * as music from './music.js';
import * as store from './store.js';
import { count, countOnce } from './track.js';
import { BUS, notes, road, leave, burst, countUp, clearFx, calm } from './fx.js';

const app = document.getElementById('app'), file = document.getElementById('file'), dlg = document.getElementById('person');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const CATS = { person: 'People', pos: 'POS', shop: 'Shops and businesses', data: 'Data', airtime: 'Airtime', card: 'Card payments', bet: 'Betting', betwin: 'Betting payouts', loan: 'Loans', fee: 'Fees', self: 'My own accounts', other: 'Other' };
const THEMES = { receipt: 'Receipt', danfo: 'Danfo', owambe: 'Owambe' };

// The statement lives only in this variable, unless the user turns on saving (store.js).
const S = { bank: 'opay', files: [], st: null, s: null, self: new Set(), view: 'land', i: 0, hide: false, names: 'full', on: null, err: '', busy: false, ready: false, q: '', cat: '', day: '', limit: 60 };
let theme = 'receipt';
try { const t = localStorage.getItem('theme'); if (THEMES[t]) theme = t; } catch {}
const setTheme = (t) => { theme = t; document.body.dataset.theme = t; try { localStorage.setItem('theme', t); } catch {} };
setTheme(theme);

const flag = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const setFlag = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const TABS = { ...BANKS, joint: 'Joint' };
{ const b = flag('bank'); if (TABS[b]) S.bank = b; }
let recents = [], remember = flag('remember') === 'yes';
async function loadRecents() { try { recents = await store.all(); } catch { recents = []; } if (S.view === 'land' && !S.busy) refresh(); }
const buzz = (v) => { if (!calm()) try { navigator.vibrate?.(v); } catch {} };

const opts = () => ({ hide: S.hide, names: S.names });
const slides = () => [...buildSlides(S.s, opts()), buildCard(S.s, opts(), S.on)];
function toast(t) { document.querySelector('.toast')?.remove(); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 3500); }

const netText = () => !navigator.onLine ? 'You are offline now. Everything still works. Go ahead.' : S.ready ? 'Saved for offline use. Turn off your data now if you like.' : 'Getting ready for offline use…';
const themeBtns = () => `<div class="themes" role="group" aria-label="Theme">${Object.entries(THEMES).map(([k, v]) => `<button data-a="theme" data-v="${k}" aria-pressed="${k === theme}">${v}</button>`).join('')}</div>`;

const tabs = () => `<div class="themes tabs" role="group" aria-label="Choose your bank">${Object.entries(TABS).map(([k, v]) => `<button data-a="bank" data-v="${k}" aria-pressed="${k === S.bank}" ${S.busy ? 'disabled' : ''}>${v}</button>`).join('')}</div>`;
const PICK = () => S.bank === 'joint' ? (S.files.length ? 'Add more statements' : 'Choose your statements') : `Choose your ${BANKS[S.bank]} statement`;
const who = () => S.bank === 'joint' ? '<b>Joint Wrapped.</b> Unofficial and not made by any bank.' : `<b>${BANKS[S.bank]} Wrapped.</b> Unofficial and not made by ${BANKS[S.bank]}.`;
const good = () => S.files.filter((f) => f.st);
// The joint list shows which files were read and which were not, with the reason.
const fileList = () => S.bank !== 'joint' || !S.files.length ? '' : `<ul class="files">${S.files.map((f, i) => `<li class="${f.st ? 'ok' : 'bad'}"><div><b>${f.st ? `${BANKS[f.st.bank]} · ${esc(f.st.name)}` : 'Could not read this file'}</b><span>${f.st ? `${f.st.wallet.length.toLocaleString()} entries, ${period(f.st).map(dateLabel).join(' to ')}` : esc(f.err)}</span><small>${esc(f.name)}</small></div><button data-a="unfile" data-v="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></li>`).join('')}</ul>
  ${S.files.some((f) => !f.st) ? `<p class="err" role="alert">${S.files.filter((f) => !f.st).length} of ${S.files.length} files could not be read. ${good().length > 1 ? 'If you continue, they will be left out.' : 'Your wrap needs at least two good files.'}</p>` : ''}
  ${good().length > 1 ? `<button class="btn" data-a="makejoint" ${S.busy ? 'disabled' : ''}>Make my joint wrap (${good().length} files)</button>` : '<p>Add at least two statements.</p>'}`;
const steps = (a) => `<ol>${a.map((x) => `<li>${x}</li>`).join('')}</ol>`;
const END = 'Come back here and upload it.';
const HOW = {
  opay: ['Open OPay and go to <b>Transactions</b>.', 'Tap <b>Download</b> at the top right.', 'Set the time frame to <b>Custom</b>.', 'Set the start date to <b>01/01/26</b> and the end date to the most recent date.', 'Choose <b>Excel</b> or <b>PDF</b> as the file type.', 'OPay sends the statement to your email. Download it from there.', END],
  kuda: ['Open Kuda and find <b>Account statement</b>.', 'Set the dates from <b>1 January</b> to today.', 'Choose <b>Excel</b> or <b>PDF</b>.', 'Download the statement to your phone.', END],
  palmpay: ['Open PalmPay and find <b>Account statement</b>.', 'Set the dates from <b>1 January</b> to today.', 'Choose <b>PDF</b>.', 'Download the statement to your phone.', END],
  moniepoint: ['Open Moniepoint and find <b>Account statement</b>.', 'Set the dates from <b>1 January</b> to today.', 'Choose <b>Excel</b> or <b>PDF</b>. If your PDF is not accepted, use Excel.', 'Download the statement to your phone.', END],
  gtbank: ['Request your <b>account statement</b> from GTBank, in the app or online.', 'Set the dates from <b>1 January</b> to today.', 'Choose <b>PDF</b>.', 'Download the statement to your phone.', END],
};
const OPEN = { receipt: ['Your year in money', 'Where your money go?'], danfo: ['Enter with your change', 'Your money took a trip'], owambe: ['Wrapped for the celebrant', 'Who did you spray this year?'] };
const LOADING = { receipt: 'Printing your year…', danfo: 'Bus is loading. Hold your change…', owambe: 'The MC is calling your name…' };
const words = (t) => t.split(' ').map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>`).join(' ');

const REPO = 'https://github.com/AnozieChibuike/opay-wrapped';
const LOGO = {
  x: 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z',
  github: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
  linkedin: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
};
const logo = (n) => `<svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><path d="${LOGO[n]}"/></svg>`;
const LINKS = [['x', 'X', 'https://x.com/0xagbero'], ['github', 'GitHub', REPO], ['linkedin', 'LinkedIn', 'https://www.linkedin.com/in/anozie-chibuike-a56750284/']];
const star = () => `<a class="star" href="${REPO}" target="_blank" rel="noopener noreferrer">${logo('github')}Star on GitHub</a>`;
const madeBy = () => `<footer class="made"><p>Made by 0xagbero</p><div>${LINKS.map(([k, n, u]) => `<a href="${u}" target="_blank" rel="noopener noreferrer" aria-label="${n}" title="${n}">${logo(k)}</a>`).join('')}</div></footer>`;

function land() {
  return `<div class="land ${S.busy ? 'busy' : ''}">${theme === 'owambe' ? notes(14) : ''}
  ${soundBtn('snd')}<p>${who()}</p>
  <div class="open"><p class="kicker">${OPEN[theme][0]}</p><h1>${words(OPEN[theme][1])}</h1></div>
  <div class="badge"><b>Your statement never leaves your phone. Turn off your data after loading the page to verify.</b><span id="net" role="status">${netText()}</span></div>
  ${tabs()}
  ${S.bank === 'joint' ? '<p>Mix statements from OPay, Kuda, PalmPay, Moniepoint and GTBank, or use several from one bank. A payment that shows up in two files of the same account is counted once.</p>' : ''}
  ${fileList()}
  ${S.err ? `<p class="err" role="alert">${esc(S.err)}</p>` : ''}
  <button class="drop" data-a="pick" ${S.busy ? 'disabled' : ''}>${S.busy ? `<span class="spin" aria-hidden="true">${theme === 'danfo' ? BUS : ''}</span><span id="prog" role="status">${LOADING[theme]}</span>` : PICK()}</button>
  <label class="keep"><input type="checkbox" data-c="remember" ${remember ? 'checked' : ''}><span><b>Save my wraps on this phone</b><br>Anyone who uses this phone can open them.</span></label>
  <img class="tally" hidden data-src="api/count?c=${{ receipt: 'ffffff', danfo: '111111', owambe: 'ffffff' }[theme]}" alt="How many years have been wrapped so far">
  ${recents.length ? `<section class="recent"><h2>Recent wraps</h2><div class="mini">${recents.map((w) => `<div class="slip"><button data-a="reopen" data-v="${esc(w.id)}"><span class="k">${w.year}</span><span>${TABS[w.st.bank] || 'OPay'}</span><b>${esc(w.first)}</b><span>${w.n.toLocaleString()} payments</span><span>Saved ${dateLabel(w.when)}</span></button><button class="del" data-a="forget" data-v="${esc(w.id)}" aria-label="Delete the ${w.year} wrap for ${esc(w.first)}">Delete</button></div>`).join('')}</div><button class="ghost" data-a="forgetall">Delete all saved wraps</button></section>` : ''}
  <p>Pick a look</p>${themeBtns()}
  <h2>How to get your statement</h2>
  ${S.bank === 'joint' ? Object.entries(BANKS).map(([k, v]) => `<details><summary>${v}</summary>${steps(HOW[k])}</details>`).join('') : steps(HOW[S.bank])}
  <p class="small">You need data to get the email. Once the file is on your phone, you can turn your data off.</p>
  <p class="small">No sign-up and no account. Your statement is read on this phone. It is gone when you close the tab, unless you choose to save it on this phone.</p>
  <p class="small">We count visits, wraps, shares and the style used. We never collect names, amounts or account numbers.</p>
  ${star()}${madeBy()}
  ${theme === 'danfo' ? road(0, 0) : ''}</div>`;
}

const counts = (sl) => !['intro', 'clock', 'peak', 'card'].includes(sl.id) && /\d/.test(sl.hero);
function bodyOf(sl) {
  const big = Math.max(...sl.hero.split(' ').map((w) => w.length)), all = sl.hero.length;
  const hs = Math.round(Math.max(24, Math.min(all > 22 ? 48 : sl.id === "months" ? 36 : 84, (theme === 'receipt' ? 325 : 430) / big)));
  const mx = sl.chart && Math.max(...sl.chart.map((b) => b.v), 1);
  return `<article class="paper" style="--hs:${hs}px">
  ${sl.private ? '<div class="priv"><span>Only you can see this slide</span></div>' : ''}
  <p class="kicker">${esc(sl.kicker)}</p><h2 class="hero"><span class="vh">${esc(sl.hero)}</span><span id="num" aria-hidden="true">${counts(sl) ? esc(sl.hero) : words(sl.hero)}</span></h2>
  ${sl.body ? `<p class="body">${esc(sl.body)}</p>` : ''}
  ${sl.chart ? `<div class="chart" aria-hidden="true">${sl.chart.map((b, k) => `<div class="${b.hot ? 'hot' : ''}" style="--i:${k};height:${(b.v / mx * 100).toFixed(1)}%"><span>${esc(b.l)}</span></div>`).join('')}</div>` : ''}
  <div>${sl.sub ? `<p class="sub">${esc(sl.sub)}</p>` : ''}${(sl.rows || []).map((r, k) => `<div class="row${r.a ? ' three' : ''}" style="--i:${k}"><span>${esc(r.l)}</span>${r.a ? `<b>${esc(r.a)}</b>` : ''}<b>${esc(r.v)}</b></div>`).join('')}</div>
  ${sl.barcode && theme === 'receipt' ? '<div class="barcode" aria-hidden="true"></div>' : ''}</article>`;
}
const IC = {
  prev: '<path d="M15 4l-8 8 8 8"/>', next: '<path d="M9 4l8 8-8 8"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v8h14v-8"/>', replay: '<path d="M4 4v6h6"/><path d="M4.5 10a8 8 0 1 1-.5 4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/>',
  sound: '<path d="M4 9v6h4l6 5V4L8 9z"/><path d="M17.5 8.5a5 5 0 0 1 0 7M20 6a8.5 8.5 0 0 1 0 12"/>', mute: '<path d="M4 9v6h4l6 5V4L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4l13 8-13 8z"/>', close: '<path d="M5 5l14 14M19 5L5 19"/>',
};
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const ibtn = (cls, a, icon, label, more = '') => `<button class="${cls}" data-a="${a}" aria-label="${label}" title="${label}" ${more}>${ic(icon)}</button>`;

const namesSel = () => `<select data-c="names" aria-label="How to show names">${[['first', 'First names'], ['full', 'Full names'], ['hide', 'Hide names']].map(([k, v]) => `<option value="${k}" ${S.names === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
const soundBtn = (cls) => ibtn(cls, 'sound', music.playing() ? 'sound' : 'mute', music.playing() ? 'Turn music off' : 'Turn music on');
const bar = (x, last) => `<div class="bar">${ibtn('x', 'hide', S.hide ? 'eyeoff' : 'eye', S.hide ? 'Show amounts' : 'Hide amounts')}${namesSel()}${soundBtn('x')}${x === 'land' && !last ? ibtn('x', 'pause', P.paused ? 'play' : 'pause', P.paused ? 'Play' : 'Pause') : ''}${ibtn('x', x, 'close', x === 'land' ? 'Close story' : 'Back to story')}</div>`;

function story() {
  const all = slides(), n = all.length, sl = all[S.i = Math.min(S.i, n - 1)], last = S.i === n - 1;
  const g = S.i % PAL[theme].length;
  const from = Math.max(0, Math.min(was, n - 1)) / (n - 1), to = S.i / (n - 1);
  return `<div class="story" data-g="${g}">${theme === 'owambe' ? notes(['intro', 'total', 'givers', 'card'].includes(sl.id) ? 12 : 5) : ''}
  <div class="prog" role="img" aria-label="Slide ${S.i + 1} of ${n}">${all.map((_, k) => `<i class="${k < S.i || last ? 'on' : k === S.i ? 'now' : ''}"><b></b></i>`).join('')}</div>
  ${bar('land', last)}
  <div class="slide" tabindex="0" aria-live="polite">${bodyOf(sl)}${last ? `<div class="opts">
    <label class="big"><input type="checkbox" data-c="hide" ${S.hide ? 'checked' : ''}>Hide naira amounts</label>
    <button class="ghost" data-a="deep">See the deep look</button>
    <button class="ghost" data-a="caption">Copy a caption</button>
    ${themeBtns()}
    <b>Choose what goes on your card</b>
    ${cardFacts(S.s, opts()).map((f) => `<label><input type="checkbox" data-c="fact" value="${f.id}" ${S.on.has(f.id) ? 'checked' : ''}>${esc(f.l)}${f.priv ? ' (private)' : ''}</label>`).join('')}
    ${star()}${madeBy()}
  </div>` : ''}</div>
  ${theme === 'danfo' ? road(from, to) : ''}
  <div class="nav">${ibtn('ghost', 'prev', 'prev', 'Back', S.i ? '' : 'disabled')}${sl.private ? '' : ibtn('ghost', 'share', 'share', 'Share')}${last ? ibtn('btn', 'restart', 'replay', 'Replay') : ibtn('btn', 'next', 'next', 'Next')}</div></div>`;
}

const filtered = () => { const q = S.q.toLowerCase(), nm = namer(S.names); return S.s.rows.filter((r) => (!S.cat || r.cat === S.cat) && (!S.day || dayKey(r.t) === S.day) && (!q || (S.names === 'full' ? r.who : nm(r)).toLowerCase().includes(q))).reverse(); };
function txRows() {
  const all = filtered(), nm = namer(S.names);
  return `<p>${all.length.toLocaleString()} found${S.day ? ` on ${esc(S.day)} <button class="ghost" data-a="clearday">Show all days</button>` : ''}</p>
  ${all.slice(0, S.limit).map((r) => `<button class="tx" data-a="person" data-v="${esc(r.key)}"><span>${esc(nm(r))}</span><b class="${r.in ? 'in' : ''}">${r.in ? '+' : '-'}${money(r.in || r.out, S.hide)}</b><small>${dateLabel(r.t)}${r.noTime ? '' : `, ${r.t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`}</small><small>${CATS[r.cat]}${r.acct && S.s.accounts.length ? `, ${esc(S.s.accounts.find((a) => a.id === r.acct)?.label || '')}` : ''}</small></button>`).join('')}
  ${all.length > S.limit ? '<button class="btn" data-a="more">Show more</button>' : ''}`;
}
function deep() {
  const s = S.s, mx = Math.max(...s.months.flatMap((m) => [m.out, m.in]), 1);
  const days = [...s.cal.values()].map((c) => c.amt).sort((a, b) => a - b), q = (p) => days[Math.floor(days.length * p)] || 0, a = q(0.5), b = q(0.85);
  const cats = {}; for (const r of s.rows) if (r.out) cats[r.cat] = (cats[r.cat] || 0) + r.out;
  return `<div class="deep"><div>${bar('story')}<h1>Deep look at ${s.year}</h1>
  <div class="two"><section><h2>Month by month</h2><p class="key"><i style="background:#210F60"></i>Went out<i style="background:#1DAF87"></i>Came in</p>
  ${s.months.map((m, k) => `<div class="mrow"><span>${MN[k]}</span><div><i class="o" style="width:${m.out / mx * 100}%"></i><i class="i" style="width:${m.in / mx * 100}%"></i></div><b><span class="inn">In ${money(m.in, S.hide)}</span><br>Out ${money(m.out, S.hide)}</b></div>`).join('')}</section>
  <section><h2>Where it went</h2>${Object.entries(cats).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<div class="row"><span>${CATS[k]}</span><b>${money(v, S.hide)}</b></div>`).join('')}</section></div>
  <section><h2>Spending days</h2><p>Darker means you spent more that day. Tap a day to see it.</p><div class="scroll"><div class="cal">${MN.map((m, k) => `<span>${m}</span>${Array.from({ length: 31 }, (_, d) => { const t = new Date(s.year, k, d + 1); if (t.getMonth() !== k) return '<span></span>'; const c = s.cal.get(dayKey(t)); return `<button data-a="day" data-v="${dayKey(t)}" class="${!c ? '' : c.amt <= a ? 'q1' : c.amt <= b ? 'q2' : 'q3'}" aria-label="${dateLabel(t)}, ${c ? `${c.n} payments` : 'no payments'}"></button>`; }).join('')}`).join('')}</div></div></section>
  <section id="search"><h2>Search everything</h2><p>Tap any row to see the full history.</p><div class="find"><input id="q" type="search" data-c="q" placeholder="Search a name" aria-label="Search a name" value="${esc(S.q)}"><select data-c="cat" aria-label="Type"><option value="">All types</option>${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${S.cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div id="tx">${txRows()}</div></section></div></div>`;
}
function person(key) {
  const rows = S.s.rows.filter((r) => r.key === key); if (!rows.length) return;
  const o = rows.filter((r) => r.out), n = rows.filter((r) => r.in), t = (a, f) => a.reduce((x, r) => x + r[f], 0);
  const isT = ['person', 'pos', 'shop', 'self'].includes(rows[0].cat);
  dlg.innerHTML = `<div><h2>${esc(namer(S.names)(rows[0]))}</h2>
  <div><div class="row"><span>You paid (${o.length})</span><b>${money(t(o, 'out'), S.hide)}</b></div><div class="row"><span>Paid you (${n.length})</span><b>${money(t(n, 'in'), S.hide)}</b></div><div class="row"><span>First time</span><b>${dateLabel(rows[0].t)}</b></div><div class="row"><span>Last time</span><b>${dateLabel(rows[rows.length - 1].t)}</b></div></div>
  ${isT && (rows[0].cat !== 'self' || S.self.has(key)) ? `<button class="ghost" data-a="me" data-v="${esc(key)}">${S.self.has(key) ? 'This is not my account' : 'This is my own account'}</button>` : ''}
  <button class="btn" data-a="closed">Close</button></div>`;
  dlg.showModal();
}

// Shows the public count when it can load, and hides it when it cannot.
function tally() {
  const i = app.querySelector('.tally');
  if (!i || !navigator.onLine) return;
  i.onload = () => { i.hidden = i.naturalWidth < 10; }; i.src = i.dataset.src;
}
let was = 0; // last slide, so the bus knows where to drive from
function render(still) {
  app.classList.toggle('still', !!still);
  queueMicrotask(tally);
  app.innerHTML = S.view === 'land' ? land() : S.view === 'story' ? story() : deep();
}
// Redraw without losing the scroll position.
function refresh() {
  const y = app.querySelector('.slide')?.scrollTop || 0, w = scrollY; was = S.i;
  render(true); const el = app.querySelector('.slide'); if (el) el.scrollTop = y; scrollTo(0, w);
}
function enter() {
  render();
  const all = slides(), sl = all[S.i];
  P.t = 0; P.n = all.length; P.total = readTime(sl);
  if (counts(sl)) countUp(document.getElementById('num'), sl.hero);
  if (S.i === all.length - 1) { burst(theme); buzz([30, 60, 30, 60, 80]); if (!S.done) { S.done = true; count('finish'); } }
}
function go(i) {
  const to = Math.max(0, Math.min(i, slides().length - 1));
  if (to === S.i) return;
  clearFx(); leave(app.firstElementChild, to > S.i ? 'fwd' : 'back');
  was = S.i; S.i = to; buzz(8); enter();
}


// Moves to the next slide by itself, like a WhatsApp status.
const P = { t: 0, total: 6000, paused: calm(), hold: false, last: 0, down: 0, x: 0, y: 0 };
const readTime = (sl) => Math.min(13000, Math.max(6000, 4500 + (sl.body || '').length * 25 + (sl.rows || []).length * 600));
const stopped = () => P.paused || P.hold || document.hidden || dlg.open || document.activeElement?.tagName === 'SELECT';
function tick(now) {
  const dt = Math.min(100, now - P.last); P.last = now;
  if (S.view === 'story' && S.s) {
    const bar = app.querySelector('.prog .now b');
    if (S.i < P.n - 1) {
      if (!stopped()) P.t += dt;
      if (bar) bar.style.transform = `scaleX(${Math.min(1, P.t / P.total)})`;
      if (P.t >= P.total) go(S.i + 1);
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
function setPaused(v) {
  P.paused = v;
  const b = app.querySelector('[data-a=pause]');
  if (b) { b.innerHTML = ic(v ? 'play' : 'pause'); b.title = v ? 'Play' : 'Pause'; b.setAttribute('aria-label', b.title); }
}
const inSlide = (e) => S.view === 'story' && e.target.closest?.('#app .slide') && !e.target.closest('.opts');
document.addEventListener('pointerdown', (e) => { P.tap = false; if (!inSlide(e) || e.button) return; P.hold = P.tap = true; P.down = performance.now(); P.x = e.clientX; P.y = e.clientY; });
document.addEventListener('pointerup', () => { P.hold = false; });
document.addEventListener('pointercancel', () => { if (P.hold) { P.hold = P.tap = false; setPaused(true); } });
document.addEventListener('wheel', (e) => { const el = e.target.closest?.('#app .slide'); if (el && el.scrollHeight > el.clientHeight + 4) setPaused(true); }, { passive: true });
document.addEventListener('click', (e) => {
  if (!inSlide(e) || !P.tap) return;
  P.tap = false;
  if (performance.now() - P.down > 350 || Math.hypot(e.clientX - P.x, e.clientY - P.y) > 12) return;
  const r = app.querySelector('.slide').getBoundingClientRect();
  if (e.clientX - r.left < r.width * 0.35) go(S.i - 1); else go(S.i + 1);
});
document.addEventListener('contextmenu', (e) => { if (inSlide(e)) e.preventDefault(); });
addEventListener('blur', () => { P.hold = false; });

// Opens a story from a new statement or a saved one.
function begin(st, self) {
  S.s = analyse(st, self); S.st = st; S.self = self;
  S.on = new Set(cardFacts(S.s, opts()).filter((x) => x.def).map((x) => x.id));
  S.i = 0; S.done = false; S.q = S.cat = S.day = ''; leave(app.firstElementChild, 'fwd'); S.view = 'story'; was = 0; P.paused = calm();
  if (flag('sound') !== 'off') music.play();
}
const wid = () => `${S.st.name}|${S.s.year}${S.st.bank && S.st.bank !== 'opay' ? `|${S.st.bank}` : ''}`;
async function keep() {
  const w = { id: wid(), first: S.s.first || 'Friend', year: S.s.year, n: S.s.nOut, when: new Date(), st: S.st, self: [...S.self] };
  try { await store.save(w); recents = await store.all(); } catch { toast('This phone could not save the wrap.'); }
}

const say = (t) => { const p = document.getElementById('prog'); if (p) p.textContent = t; };
async function readFile(f, pre = '') {
    if (/\.(jpe?g|png|heic|webp)$/i.test(f.name)) throw new Error('This is a picture. Please choose the Excel (.xlsx) or PDF file from your bank.');
    if (!/\.(xlsx|pdf)$/i.test(f.name)) throw new Error('We cannot read this kind of file. Please choose an Excel (.xlsx) or PDF (.pdf) file.');
    if (f.size > 30e6) throw new Error('This file is too big to be a bank statement.');
    const bytes = new Uint8Array(await f.arrayBuffer());
    const pdf = bytes[0] === 37 && bytes[1] === 80 && bytes[2] === 68 && bytes[3] === 70; // starts with %PDF
    const st = pdf ? await parsePdf(bytes, (n, all) => { if (n % 5 === 0) say(`${pre}Reading page ${n} of ${all}`); }) : parseStatement(bytes);
    delete st.seen;
    return st;
}
const pause = () => new Promise((r) => setTimeout(r, 1200)); // let the loading animation play
async function load(list) {
  const fs = [...(list || [])];
  if (!fs.length || S.busy) return;
  S.err = ''; S.busy = true; render(true);
  try {
    if (S.bank === 'joint') { await addFiles(fs); S.busy = false; file.value = ''; render(true); return; }
    if (fs.length > 1) throw new Error('Choose one file here. To use more than one, tap Joint.');
    const [st] = await Promise.all([readFile(fs[0]), pause()]);
    if (st.bank !== S.bank) throw new Error(`This is ${BANKS[st.bank] === 'OPay' ? 'an' : 'a'} ${BANKS[st.bank]} statement, but you chose ${BANKS[S.bank]}. Tap ${BANKS[st.bank]} above and choose the file again.`);
    begin(st, new Set());
    if (remember) await keep();
    count('wrap'); countOnce('firstwrap'); count(theme);
  } catch (e) { S.err = e.message || 'Something went wrong while reading this file.'; }
  S.busy = false; file.value = ''; S.view === 'story' ? enter() : render(); if (S.view === 'story') scrollTo(0, 0);
}
async function addFiles(fs) {
  for (const [i, f] of fs.entries()) {
    if (S.files.length >= 20) { S.err = 'You can add up to 20 files.'; break; }
    if (S.files.some((x) => x.name === f.name && x.size === f.size)) { toast(`${f.name} is already added`); continue; }
    const pre = fs.length > 1 ? `File ${i + 1} of ${fs.length}. ` : ''; say(`${pre}Reading…`);
    await new Promise((r) => setTimeout(r, 60)); // let the screen update first
    try { S.files.push({ name: f.name, size: f.size, st: await readFile(f, pre) }); }
    catch (e) { S.files.push({ name: f.name, size: f.size, err: e.message || 'Something went wrong while reading this file.' }); }
  }
}
async function makeJoint() {
  if (S.busy || good().length < 2) return;
  if (flag('sound') !== 'off') music.unlock();
  S.err = ''; S.busy = true; render(true);
  try {
    await pause();
    const st = combine(good().map((f) => f.st));
    begin(st, new Set()); S.files = [];
    if (st.dropped) toast(`${st.dropped.toLocaleString()} repeated entries counted once`);
    if (remember) await keep();
    count('wrap'); countOnce('firstwrap'); count(theme);
  } catch (e) { S.err = e.message || 'Something went wrong while joining these files.'; }
  S.busy = false; S.view === 'story' ? enter() : render(); if (S.view === 'story') scrollTo(0, 0);
}
async function share() {
  const all = slides(), sl = all[S.i]; if (sl.private) return;
  setPaused(true); // stay on this slide while sharing
  count('share');
  try {
    const blob = await drawCard(sl, theme, S.i), f = new File([blob], `wrapped-${sl.id}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) {
      try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Image saved');
  } catch { toast('We could not make the image. Please try again.'); }
}
function erase() { clearFx(); music.stop(); Object.assign(S, { files: [], st: null, s: null, self: new Set(), on: null, view: 'land', err: '' }); dlg.innerHTML = ''; render(); }

const A = {
  bank: (v) => { if (S.busy || v === S.bank) return; S.bank = v; S.err = ''; setFlag('bank', v); refresh(); },
  unfile: (i) => { S.files.splice(+i, 1); refresh(); }, makejoint: makeJoint,
  pick: () => { file.multiple = S.bank === 'joint'; if (flag('sound') !== 'off') music.unlock(); file.click(); },
  sound: () => { if (music.playing()) { music.stop(); setFlag('sound', 'off'); } else { music.play(); setFlag('sound', 'on'); } refresh(); },
  reopen: (id) => { const w = recents.find((x) => x.id === id); if (!w || S.busy) return; music.unlock(); try { begin(w.st, new Set(w.self)); enter(); scrollTo(0, 0); } catch { toast('This saved wrap could not open.'); } },
  forget: async (id) => { try { await store.remove(id); toast('Deleted'); } catch { toast('Could not delete it. Please try again.'); } loadRecents(); },
  forgetall: async () => { try { await store.clear(); toast('All saved wraps deleted'); } catch { toast('Could not delete them. Please try again.'); } loadRecents(); },
  caption: async () => {
    const s = S.s, t = `My ${s.year} money wrapped: I am ${s.persona[0]}. ${s.nOut.toLocaleString()} payments${s.data.gb ? ` and ${Math.round(s.data.gb)}GB of data` : ''}. Get yours: ${location.origin}`;
    try { await navigator.clipboard.writeText(t); toast('Caption copied'); } catch { toast('This phone would not copy the caption.'); }
  }, theme: (v) => { if (v === theme) return; const el = app.firstElementChild; leave(el, 'swap'); document.querySelector('.leaving')?.setAttribute('data-was', theme); setTheme(v); S.view === 'land' ? render() : refresh(); }, hide: () => { S.hide = !S.hide; refresh(); },
  pause: () => setPaused(!P.paused), next: () => go(S.i + 1), prev: () => go(S.i - 1), restart: () => go(0), share, land: erase,
  deep: () => { clearFx(); S.view = 'deep'; S.limit = 60; render(); scrollTo(0, 0); }, story: () => { S.view = 'story'; was = S.i; render(); },
  more: () => { S.limit += 100; document.getElementById('tx').innerHTML = txRows(); },
  day: (v) => { S.day = v; S.limit = 60; document.getElementById('tx').innerHTML = txRows(); document.getElementById('search').scrollIntoView(); },
  clearday: () => { S.day = ''; document.getElementById('tx').innerHTML = txRows(); },
  person, closed: () => dlg.close(),
  me: (v) => { S.self.has(v) ? S.self.delete(v) : S.self.add(v); S.s = analyse(S.st, S.self); dlg.close(); refresh(); toast('Totals updated'); if (recents.some((w) => w.id === wid())) keep(); },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a]?.(b.dataset.v); });
document.addEventListener('change', (e) => {
  const c = e.target.dataset?.c;
  if (c === 'remember') { remember = e.target.checked; setFlag('remember', remember ? 'yes' : 'no'); }
  else if (c === 'names') { S.names = e.target.value; refresh(); }
  else if (c === 'hide') { S.hide = e.target.checked; refresh(); }
  else if (c === 'fact') { e.target.checked ? S.on.add(e.target.value) : S.on.delete(e.target.value); refresh(); }
  else if (c === 'cat') { S.cat = e.target.value; S.limit = 60; document.getElementById('tx').innerHTML = txRows(); }
});
document.addEventListener('input', (e) => { if (e.target.dataset?.c === 'q') { S.q = e.target.value; S.limit = 60; document.getElementById('tx').innerHTML = txRows(); } });
document.addEventListener('keydown', (e) => { if (S.view !== 'story' || /INPUT|SELECT/.test(e.target.tagName)) return; if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPaused(!P.paused); } if (e.key === 'ArrowRight') go(S.i + 1); if (e.key === 'ArrowLeft') go(S.i - 1); });
let tx = 0, ty = 0;
document.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
document.addEventListener('touchend', (e) => { if (S.view !== 'story') return; const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) go(S.i + (dx < 0 ? 1 : -1)); }, { passive: true });
file.addEventListener('change', () => load(file.files));
document.addEventListener('dragover', (e) => { e.preventDefault(); document.querySelector('.drop')?.classList.add('over'); });
document.addEventListener('dragleave', () => document.querySelector('.drop')?.classList.remove('over'));
document.addEventListener('drop', (e) => { e.preventDefault(); if (S.view === 'land') load(e.dataTransfer.files); });
const net = () => { const n = document.getElementById('net'); if (n) n.textContent = netText(); };
addEventListener('online', net); addEventListener('offline', net);
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.ready.then(() => { S.ready = true; net(); }); }
render();
loadRecents();
countOnce('new');
count('visit');
