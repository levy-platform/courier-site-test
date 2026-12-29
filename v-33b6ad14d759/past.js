'use strict';
/* ---- one month at a time: the choice above «ימים שעברו» and «נתונים», and loading a month that is not here yet ---- */
/* the month on the screen. Nothing chosen is the current month, also after midnight of the last day. */
const monState = () => route() === 'data' ? U.bi : U.hist;
const shownMon = () => monState().mon ?? monOf(TODAY);
const hasMon = m => m >= S.from;
const LOAD = { m: 0, bad: 0, text: '' }; // the month on its way, and the one that failed with the engine's words

async function loadMon(m) {
  if (LOAD.m === m) return;
  LOAD.m = m; LOAD.bad = 0;
  let r;
  try { r = await ENGINE.ensure(m, addMon(S.from, -1)); } catch { r = { ok: false }; }
  takeSnapshot();
  if (LOAD.m !== m) return; // another month was asked for meanwhile, and it draws when it is here
  LOAD.m = 0;
  /* a month that did not arrive is never shown as a month without work */
  if (!r.ok || !hasMon(m)) { LOAD.bad = m; LOAD.text = r.message || `לא הצלחנו לטעון את ${mtitle(m)}.`; }
  const p = P[route()];
  if (p === P.history || p === P.data) p.repaint();
}
/* in place of the content of a month that is not loaded. '' when it is. mount() starts the loading. */
const monGap = m => hasMon(m) ? '' : LOAD.bad === m
  ? `<div class="frame"><div class="empty" role="alert">${esc(LOAD.text)}<div style="margin-top:12px"><button type="button" class="btn sm" data-act="monretry">נסה שוב</button></div></div></div>`
  : `<div class="frame"><div class="empty" role="status" aria-busy="true">טוען את ${mtitle(m)}…</div></div>`;
const monMount = m => { if (!hasMon(m) && LOAD.bad !== m) loadMon(m); };
/* the arrows of the calendar. There is nothing past after the current month. */
const monNav = m => `<div class="acts"><button type="button" class="ib" data-act="mongo" data-v="-1" aria-label="החודש הקודם" ${m <= (S.first ?? 0) ? 'disabled' : ''}>${ic('chevR')}</button>
  <button type="button" class="btn sm" data-act="mongo" data-v="0">החודש</button>
  <button type="button" class="ib" data-act="mongo" data-v="1" aria-label="החודש הבא" ${m >= monOf(TODAY) ? 'disabled' : ''}>${ic('chevL')}</button></div>`;
ACT.mongo = b => {
  const v = +b.dataset.v, u = monState(), to = v ? addMon(shownMon(), v) : monOf(TODAY);
  u.mon = to < monOf(TODAY) ? to : null;
  LOAD.bad = 0;
  go(route());
};
ACT.monretry = () => { LOAD.bad = 0; P[route()].repaint(); };
/* the connection is back: a month that did not arrive is asked for again */
const monBack = () => { if (LOAD.bad && (route() === 'history' || route() === 'data')) ACT.monretry(); };

/* draws the screen again and leaves the keyboard, the caret and the scroll where they were */
function paintPage(p) {
  const v = $('view'), a = document.activeElement, top = v.scrollTop;
  let key = '', caret = null;
  if (v.contains(a) && a !== v) {
    key = a.id ? '#' + a.id : '[data-act]' + ['act', 'v', 'day', 'stop', 'd'].map(k => a.dataset[k] != null ? `[data-${k}="${CSS.escape(a.dataset[k])}"]` : '').join('');
    if (a.matches('input')) caret = [a.selectionStart, a.selectionEnd];
  }
  tip(null);
  v.innerHTML = p.html();
  p.mount();
  v.scrollTop = top;
  const b = key && v.querySelector(key);
  if (b) { b.focus({ preventScroll: true }); if (caret) b.setSelectionRange(...caret); }
}

/* a date of another year says its year */
const dyear = d => dshort(d) + (dayY(d) === dayY(TODAY) ? '' : '.' + dayY(d));

/* ---------- ימים שעברו ---------- */
/* a day that passed and was not closed belongs here even when nothing was written in it */
const pastDays = m => { const w = new Set(workDays(m)); return monDays(m).filter(d => w.has(d) || (S.days[d]?.state === 'open' && dayStops(d).length)); };
function pastStatus(d) {
  if (moneyDay(d)) return `<span class="st">${MONEY_DAY}</span>`;
  const st = S.days[d]?.state, n = S.debts.filter(x => x.day === d).length;
  return st === 'open' ? '<span class="st att">עוד לא נסגר</span>' : st === 'live' || st === 'plan' ? '<span class="st blue">עוד פתוח</span>'
    : n ? `<span class="st bad due">${n === 1 ? 'לקוח אחד לא שילם' : n + ' לא שילמו'}</span>` : '<span class="st">סגור</span>';
}
const pastRow = d => PHONE.matches ? dayCard(dmid(d), allTotal(d), stopsT(dayStops(d).length), d, pastStatus(d), dayOpens(d)) : `<tr class="go" tabindex="0" data-act="day" data-day="${d}"><td><b>${dshort(d)}</b></td><td class="mu">${WEEKDAYS[wdi(d)]}</td><td>${dayStops(d).length}</td>
  <td class="num">${nis(total('recv', d))}</td><td class="num">${nis(coTotal(d))}</td><td class="num"><b>${nis(allTotal(d))}</b></td><td>${pastStatus(d)}</td></tr>`;

/* a delivery on a phone: who, where and what at the start of the row, the sums at its end.
   Paid or not is said of the customer's sum, so it stands right under it and not under the company's */
const stopCard = (x, cos, state, view) => `<tr class="go sd" tabindex="0" data-act="day" data-day="${x.day}" data-stop="${esc(x.id)}">
  <td><b>${esc(who(x))}</b><small>${esc(x.addr)}</small><small>${view}${[dyear(x.day), certH(x), KIND[x.kind]?.replaceAll(' ', '\u00a0'), x.kind === 'transfer' && !cos.length ? CO[x.co] : ''].filter(Boolean).join(' · ')}</small></td>
  <td class="num">${x.priv ? `<b>${nis(x.priv)}</b>${state}` : ''}${cos.map(k => x.priv ? `<small>${CO[k]}${x.cos[k] ? ' ' + nis(x.cos[k]) : ''}</small>` : `${x.cos[k] ? `<b>${nis(x.cos[k])}</b>` : ''}<small>${CO[k]}</small>`).join('')}${x.priv ? '' : state}</td></tr>`;
function histRows() {
  const q = U.hist.q.trim(), found = SEARCH.match(q), m = shownMon();
  /* words look in every month that is here; without them it is the month above */
  const list = S.d.filter(x => x.done && (q || monOf(x.day) === m)
    && (!U.hist.kind || x.kind === U.hist.kind)
    && (!U.hist.st || (U.hist.st === 'unpaid' ? x.priv > 0 && !x.paid : U.hist.st === 'asked' ? x.req : x.fail))
    && (!q || found(x)))
    .sort((a, b) => b.day - a.day || (b.t || 0) - (a.t || 0));
  const all = `מ${mtitle(Math.max(S.from, S.first ?? 0))} ועד היום`;
  /* the overview counts only what was delivered: here the failed ones are in the list too, and it says how many */
  const bad = list.filter(x => x.fail).length;
  $('h-n').textContent = delT(list.length) + (!bad ? '' : bad === list.length ? (bad === 1 ? ' שנכשלה' : ' שנכשלו') : bad === 1 ? ', אחת מהן נכשלה' : `, ${bad} מהן נכשלו`) + (q ? ' · ' + all : '');
  $('h-more').hidden = !q || S.from <= (S.first ?? 0);
  return list.map(x => {
    /* a stop can belong to several companies, each with its own sum */
    const cos = KEYS.filter(k => k in x.cos);
    const view = x.certId ? ` <button type="button" class="ib certv" data-act="viewcert" data-id="${esc(x.id)}" aria-label="צפייה בתעודה" title="צפייה בתעודה">${ic('doc', 15)}</button>` : '';
    const state = `${x.fail ? `<span class="st bad">נכשלה</span>${x.priv && !x.paid ? '<small class="due">לא שולם</small>' : ''}` : x.priv ? (x.paid ? '<span class="st ok">שולם</span>' : `<span class="st bad due">לא שולם</span>${x.got > 0 ? `<small>התקבלו ${nis(x.got)}</small>` : ''}`) : cos.length ? '<span class="st">לחברה</span>' : '<span class="st">בלי תשלום</span>'}${x.req ? `<small><span class="asked">${MARK.asked}</span></small>` : ''}`;
    if (PHONE.matches) return stopCard(x, cos, state, view);
    return `<tr class="go" tabindex="0" data-act="day" data-day="${x.day}" data-stop="${esc(x.id)}"><td>${dyear(x.day)}</td><td><b>${esc(who(x))}</b><small>${esc(x.addr)}</small></td>
    <td>${certH(x)}${view}<small>${KIND[x.kind] ?? ''}</small></td><td>${cos.map(k => `<div>${CO[k]}</div>`).join('') || (x.kind === 'transfer' ? CO[x.co] ?? '' : '<span class="mu">פרטי</span>')}</td><td class="num">${x.priv ? nis(x.priv) : ''}</td><td class="num">${cos.map(k => `<div>${x.cos[k] ? nis(x.cos[k]) : '&nbsp;'}</div>`).join('')}</td>
    <td>${state}</td></tr>`;
  }).join('')
    || `<tr><td colspan="7" class="empty">${q || U.hist.kind || U.hist.st ? 'לא נמצאו אספקות.' : `אין אספקות ב${mtitle(m)}.`}</td></tr>`;
}
P.history = {
  html() {
    const m = shownMon(), gap = monGap(m), t = U.hist.tab, o = (v, label, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${label}</option>`;
    const days = gap ? [] : pastDays(m), dn = S.d.filter(x => x.done && monOf(x.day) === m).length;
    const stops = S.d.filter(x => days.includes(x.day)), unmade = stops.filter(x => !x.done).length, noMark = `${unmade === 1 ? 'אחת' : unmade} בלי רישום מסירה`;
    return `<div class="page"><div class="ph"><div><div class="meta">${mtitle(m)}</div><h1>ימים שעברו</h1></div>${monNav(m)}</div>
      ${tabsH('htab', t, [['days', 'ימים', gap ? null : days.length], ['stops', 'אספקות', gap ? null : dn]])}
      ${gap ? `<div style="margin-top:16px">${gap}</div>` : t === 'days' ? `<div class="frame" style="margin-top:16px">${days.length ? `<table class="t">${DAYS_HEAD}<tbody>${[...days].reverse().map(pastRow).join('')}</tbody>
          <tfoot>${PHONE.matches ? dayCard(`סה״כ ${mname(m)}`, allTotal(m), stopsT(stops.length), m, unmade ? `<small>${noMark}</small>` : '') : `<tr><td colspan="2">סה״כ ${mname(m)}</td><td>${stops.length}${unmade ? `<small>${noMark}</small>` : ''}</td><td class="num">${nis(total('recv', m))}</td><td class="num">${nis(coTotal(m))}</td><td class="num">${nis(allTotal(m))}</td><td></td></tr>`}</tfoot></table>` : `<div class="empty">אין ימי עבודה ב${mtitle(m)}.</div>`}</div>`
        : `<div class="filters"><div class="srch">${ic('search', 16)}<input id="h-q" value="${esc(U.hist.q)}" placeholder="חיפוש לפי שם, כתובת, טלפון או תעודה" aria-label="חיפוש באספקות" autocomplete="off" dir="auto"></div>
            <select class="inp" id="h-kind" aria-label="סוג התעודה">${o('', 'כל הסוגים', U.hist.kind)}${Object.entries(KIND).map(([k, v]) => o(k, v, U.hist.kind)).join('')}</select>
            <select class="inp" id="h-st" aria-label="מצב">${o('', 'כל המצבים', U.hist.st)}${o('unpaid', MARK.unpaid, U.hist.st)}${o('asked', MARK.asked, U.hist.st)}${o('fail', 'נכשלה', U.hist.st)}</select>
            <span class="grow"></span><span class="meta" id="h-n" role="status"></span></div>
          <div class="frame"><table class="t"><thead><tr><th>תאריך</th><th>לקוח</th><th>תעודה</th><th>חברה</th><th class="num">מהלקוח</th><th class="num">לחברה</th><th>מצב</th></tr></thead><tbody id="h-body"></tbody></table></div>
          <p class="note" id="h-more" hidden><button type="button" class="lnk" data-act="histmore">חיפוש גם בחצי השנה שלפני כן</button></p>`}
      ${gap || (t === 'days' && !days.length) ? '' : '<p class="note" id="h-note">לחיצה על שורה פותחת את היום על המפה. תיקון של סכום או של פרט נעשה ב«טבלאות», ומשם הוא מגיע לכל מקום.</p>'}</div>`;
  },
  mount() {
    monMount(shownMon());
    if (!$('h-body')) return;
    const paint = () => { $('h-body').innerHTML = histRows(); $('h-note').hidden = !!$('h-body').querySelector('.empty'); };
    $('h-q').oninput = e => { U.hist.q = e.target.value; paint(); };
    $('h-kind').onchange = e => { U.hist.kind = e.target.value; paint(); };
    $('h-st').onchange = e => { U.hist.st = e.target.value; paint(); };
    paint();
  },
  repaint() { paintPage(P.history); },
};
ACT.htab = b => { U.hist.tab = b.dataset.v; P.history.repaint(); };
ACT.histmore = async b => {
  b.disabled = true; b.textContent = 'טוען…';
  await loadMon(Math.max(addMon(S.from, -6), S.first ?? 0));
  if (LOAD.bad) { say(LOAD.text); LOAD.bad = 0; }
};
