'use strict';
/* The screens. Each is html() plus an optional mount(). All of them read the sums in data.js,
   so a figure on a screen is always the figure in the tables. ACT holds what a click on [data-act] does. */

const P = {}, ACT = {};
/* the commands that read or change a sum, as the engine has them */
const MONEY_CMD = /^(cells|restoreCells|markCells|payment|mark|sheetUndo|sheetRedo|debtPaid|setGot|companyPaid|companyUnpaid|deleteDay|saveDelivery|closeDay|cert(?!Upload).*)$/;
const many = (n, one, plural) => n === 1 ? one : n + ' ' + plural;
const stopsT = n => many(n, 'עצירה אחת', 'עצירות');
const delT = n => many(n, 'אספקה אחת', 'אספקות');
const dmid = d => 'יום ' + WEEKDAYS[wdi(d)] + ', ' + dshort(d);
const coDay = coTotal;
const dueCount = () => S.debts.length + S.coDebts.length;
const phoneH = s => { const m = /^(?:\+?972|0)(5\d)(\d{3})(\d{4})$/.exec(String(s ?? '').replace(/[\s-]/g, '')); return ltr(m ? `0${m[1]}-${m[2]}-${m[3]}` : s); };
/* the same, and on a phone a press on a whole number dials it */
const telH = s => PHONE.matches && /^\+?\d{9,12}$/.test(String(s ?? '').replace(/[\s-]/g, '')) ? `<a class="tel" href="tel:${esc(String(s).replace(/[\s-]/g, ''))}">${phoneH(s)}</a>` : phoneH(s);
const withStops = () => [...new Set(S.d.map(x => x.day))].sort((a, b) => a - b);
const certH = x => x.cert ? `<span class="k-${x.kind}">${esc(x.cert)}</span>` : '';
/* a text with the number of a certificate in it, in the color of its kind (rule 9) */
const inkCert = (text, kind) => kind ? esc(text).replace(/(תעודה )(\d[\w\-\/]*)(?!.*תעודה \d)/, `$1<span class="k-${kind}">$2</span>`) : esc(text);
/* from 11 up Hebrew counts in the singular: «31 יום» */
const daysT = n => n + (n > 10 ? ' יום' : ' ימים');
const ago = d => { const n = dayDiff(TODAY, d); return n === 0 ? 'היום' : n === 1 ? 'אתמול' : n === 2 ? 'לפני יומיים' : `לפני ${daysT(n)}`; };
const cityKey = name => Object.keys(CITY).find(k => CITY[k][2] === name) || 'tlv';
const cityOpts = sel => Object.entries(CITY).sort((a, b) => a[1][2].localeCompare(b[1][2], 'he')).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v[2]}</option>`).join('');
const tabsH = (act, cur, list) => `<div class="tabs" role="tablist">${list.map(([v, label, n]) => `<button type="button" role="tab" data-act="${act}" data-v="${v}" aria-selected="${v === cur}">${label}${n != null ? `<span class="cnt">${n}</span>` : ''}</button>`).join('')}</div>`;

function dayStatus(day) {
  const ds = dayStops(day);
  if (!ds.length) return moneyDay(day) ? `<span class="st">${MONEY_DAY}</span>` : '';
  const state = planOf(day).state;
  if (state === 'live') return '<span class="st blue">המסלול התחיל</span>';
  if (state === 'plan') return '<span class="st blue">מתוכנן</span>';
  if (state === 'open') return '<span class="st att">עוד לא נסגר</span>';
  const u = ds.filter(x => x.done && x.priv > 0 && !x.paid).length;
  return u ? `<span class="st bad due">${u === 1 ? 'לקוח אחד לא שילם' : u + ' לא שילמו'}</span>` : '<span class="st">סגור</span>';
}
/* On a phone a day is two short lines and not seven columns: the day and its sum, and under them the rest. PHONE is asked
   here and in the screens only where the css (mobile-pages.css) cannot do it alone. */
const dayCard = (head, sum, stops, when, status, open = '') => `<tr class="dr${open ? ' go' : ''}"${open}><td><b>${head}</b></td><td class="num"><b>${nis(sum)}</b></td>
  <td class="mu">${[stops, nis(total('recv', when)) + ' מלקוחות', nis(coTotal(when)) + ' מפנטהאוז'].map((t, i) => `<span class="nb">${i ? '· ' : ''}${t}</span>`).join(' ')}</td><td>${status}</td></tr>`;
const dayOpens = d => ` tabindex="0" data-act="day" data-day="${d}"`;
const dayRow = d => PHONE.matches ? dayCard(dmid(d), dayTotal(d), stopsT(dayStops(d).length), d, dayStatus(d), dayOpens(d)) : `<tr class="go" tabindex="0" data-act="day" data-day="${d}"><td><b>${dshort(d)}</b></td><td class="mu">${WEEKDAYS[wdi(d)]}</td><td>${dayStops(d).length}</td>
  <td class="num">${nis(total('recv', d))}</td><td class="num">${nis(coDay(d))}</td><td class="num"><b>${nis(dayTotal(d))}</b></td><td>${dayStatus(d)}</td></tr>`;
const DAYS_HEAD = '<thead><tr><th>תאריך</th><th>יום</th><th>עצירות</th><th class="num">התקבל מלקוחות</th><th class="num">פנטהאוז</th><th class="num">סה״כ</th><th>מצב</th></tr></thead>';


/* ---- a place where the data is still on its way, and one where it did not arrive ---- */
const LOAD_FAILED = 'הנתונים לא נטענו. נסה שוב בעוד רגע.';
const loadingHtml = text => `<div class="hold" aria-busy="true"><div class="ai-dots" aria-hidden="true"><i></i><i></i><i></i></div><p role="status">${text}</p></div>`;
const failedHtml = (text, act, more = '') => `<div class="hold" role="alert"><p>${esc(text)}</p><button type="button" class="btn" data-act="${act}"${more}>נסה שוב</button></div>`;

/* Which months are here. A screen that shows a month asks first:
     const gap = MONTHS_IN.gap(m); if (gap) ... draw gap (html) in place of the month
   A month nobody asked for yet is loaded by that, and the screen is repainted when it is here. So a month that did
   not arrive is never drawn as an empty one. */
const MONTHS_IN = (() => {
  let have = new Map(), turn = 0; // month: 'load', 'ok', or the words of a failure
  const range = (from, to) => { const a = []; for (let m = from; m <= to; m = addMon(m, 1)) a.push(m); return a; };
  const failedOnes = () => [...have].filter(([, v]) => v !== 'ok' && v !== 'load').map(([m]) => m).sort((a, b) => a - b);
  async function load(from, to) {
    const want = range(from, to).filter(m => have.get(m) !== 'ok'), mine = turn;
    if (!want.length) return { ok: true };
    for (const m of want) have.set(m, 'load');
    if (phase === 'ok') repaint();
    let r;
    try { r = await ENGINE.ensure(want[0], want.at(-1)); } catch (e) { console.error(e); r = { ok: false }; }
    if (mine !== turn) return { ok: false }; /* somebody signed out meanwhile */
    const message = r.message || LOAD_FAILED;
    for (const m of want) if (have.get(m) !== 'ok') have.set(m, r.ok ? 'ok' : message);
    takeSnapshot();
    if (phase === 'ok') repaint();
    return r.ok ? r : { ok: false, message };
  }
  return {
    load,
    gap(m) {
      const v = have.get(m);
      if (v === 'ok') return '';
      if (v === undefined) queueMicrotask(() => { if (have.get(m) === undefined) load(m, m); });
      return v === undefined || v === 'load' ? loadingHtml(`${mtitle(m)} נטען…`) : failedHtml(v, 'mretry', ` data-m="${m}"`);
    },
    /* the same for a run of months and without html: 'ok', 'wait' or {err: the words of the failure} */
    state(from, to = from) {
      const all = range(from, to), v = all.map(m => have.get(m));
      if (v.includes(undefined)) queueMicrotask(() => { if (all.some(m => have.get(m) === undefined)) load(from, to); });
      const err = v.find(x => x && x !== 'ok' && x !== 'load');
      return err ? { err } : v.every(x => x === 'ok') ? 'ok' : 'wait';
    },
    loading: () => [...have.values()].includes('load'),
    failed: () => failedOnes().some(m => m < monOf(TODAY)),
    again() { const a = failedOnes(); if (a.length) load(a[0], a.at(-1)); },
    forget() { have = new Map(); turn++; },
  };
})();

/* «בטל» that did not reach the server stays on the screen until it is pressed again, another word comes, or the screen is left. */
const againB = run => ({ label: 'נסה שוב', run, stay: true });

/* Every change goes through here: runs a command of the engine, repaints, and says what happened.
   doneText shows the message with «בטל» when the engine can undo. A refusal shows the engine's own words.
   When the engine has a question first, it is shown, and the same command is sent again with the answer. */
async function act(name, args, doneText, asks = true) {
  const by = person;
  let r;
  /* the word and the «בטל» of the change before are not of this one, which will have its own */
  if (doneText && saying && !staying) unsay();
  try { r = await ENGINE.run(name, args); } catch (e) { console.error(e); r = { ok: false, message: 'השינוי לא נשמר. נסה שוב בעוד רגע.' }; }
  /* the session ended, or somebody else sits here now: no question and no word about the customers of before */
  if (person !== by) return { ok: false };
  if (phase === 'in') { SIGNIN.unsaved(r.ok); return { ...r, ask: null, needName: null, message: '' }; }
  /* its question came after the lock: it names the sums, and an answer would only be refused */
  if (!r.ok && (r.ask || r.needName) && LOCK.on() && MONEY_CMD.test(name)) r = { ok: false, locked: true };
  if (!r.ok && r.ask && asks) return new Promise(done => ask(r.ask.title, r.ask.text,
    [...r.ask.options.map(o => [o.label, o.note, () => done(act(name, { ...args, answer: o.key }, doneText))]), ['ביטול', '', () => done({ ok: false })]]));
  /* The sums are locked. The password is asked for, and a change of money is never sent again by itself: the button is pressed again. */
  if (r.locked) { LOCK.ask(name === 'undo' ? () => say('השינוי האחרון עוד לא בוטל.', { label: 'בטל', run: () => act(name, args) }) : undefined); return { ok: false, locked: true, message: '' }; }
  if (!r.ok) { if (r.message) say(r.message, r.undo ? againB(() => act('undo', { token: r.undo })) : undefined); return r; }
  /* a word of the app is about what became of it on the phone, and says more */
  if (r.message || doneText) say(r.message || doneText, r.undo ? { label: 'בטל', run: () => act('undo', { token: r.undo }) } : undefined);
  return r;
}
