'use strict';
/* ---------- סקירה ---------- */

ACT.monthsagain = () => MONTHS_IN.again();
/* what stands where the data would be, while it loads or after it failed */
const notIn = st => st === 'wait' ? '<div class="empty" role="status">טוען…</div>'
  : `<div class="empty" role="alert">${esc(st.err)}<br><button type="button" class="lnk" data-act="monthsagain">נסה שוב</button></div>`;

/* the mockup's list of names: four, and then «ועוד» */
const names4 = a => a.slice(0, 4).map(esc).join(', ') + (a.length > 4 ? ' ועוד' : '');
/* a month with its year only when it is not this year */
const mnear = m => Math.floor(m / 100) === dayY(TODAY) ? mname(m) : mtitle(m);

const infoDays = is => Object.keys(S.days).map(Number).filter(is).sort((a, b) => a - b);
const waitDays = () => infoDays(d => S.days[d].wait);
/* a day that passed with nothing but a certificate in it has nothing to close: its certificate is among those that wait */
const openDays = () => infoDays(d => S.days[d].state === 'open' && dayStops(d).length);

/* ---- «מה צריך לעשות עכשיו»: four buttons, with no sum in them ---- */
/* What an open stop of the next day misses is the engine's to say (lacks, in ENGINE.times). Here are only the words. */
const LACK = { addr: 'אין כתובת', ask: 'הכתובת עדיין בחיפוש במפה', fail: 'החיפוש במפה לא הצליח', place: 'אין מיקום על המפה', phone: 'אין טלפון', hour: 'אין שעת הגעה' };
const lacksOf = l => l.lacks.map(k => k === 'place' && LOCATE.state(byId(l.id)) || k);   /* a place that is still looked for is not one that is not on the map */
const forN = n => n === 1 ? 'לאחת' : 'ל-' + n;
/* an address is what was not found, so it is counted and not the stop */
const lackText = (k, n) => k !== 'place' || GOOGLE.without() ? `${forN(n)} ${LACK[k]}` : n === 1 ? 'כתובת אחת לא אותרה' : n + ' כתובות לא אותרו';
/* a line breaks between the parts, and not inside one */
const parted = (a, by) => a.map(x => x.replaceAll(' ', '\u00a0')).join(by);
const wdShort = d => `${WEEKDAYS[wdi(d)]} ${dshortY(d)}`;
function homeNow(nx, T) {
  /* certificates and days that were not closed may be in any month of the year behind, and those come after the page */
  const st = MONTHS_IN.state(addMon(monOf(TODAY), -12), addMon(monOf(TODAY), 1)), all = st === 'ok';
  const tile = (k, label, big, sub, attrs, warn) => `<button type="button" class="kpi${warn ? ' warn' : ''}" data-k="${k}" ${attrs}><small>${label}</small><b>${big}</b><span>${sub}</span></button>`;
  const count = n => all ? n : 'לפחות ' + n;
  const none = (k, label, sub, attrs) => all ? tile(k, label, 'אין', sub, attrs)
    : st === 'wait' ? tile(k, label, 'עוד לא ידוע', 'הנתונים נטענים…', attrs) : tile(k, label, 'עוד לא ידוע', 'חלק מהנתונים לא נטענו. לחיצה כאן מנסה שוב.', 'data-act="monthsagain"');
  const out = [], day = nx && `data-act="day" data-day="${nx}"`, pick = 'data-act="go" data-to="calendar"';

  if (nx) {
    const left = T.legs.filter(l => !byId(l.id).done), bad = left.filter(l => l.lacks.length);
    out.push(tile('next', 'יום העבודה הבא', `${nx === TODAY ? 'היום' : nx === addDays(TODAY, 1) ? 'מחר' : WEEKDAYS[wdi(nx)]}, ${dshortY(nx)}`,
      parted([many(left.length, 'עצירה פתוחה אחת', 'עצירות פתוחות'), 'יציאה ' + hm(T.dep)], ' · ') + '<br>' + finishT(T), day));
    out.push(bad.length ? tile('lack', 'עצירות שחסרים בהן פרטים', bad.length, parted(Object.keys(LACK).map(k => [k, bad.filter(l => lacksOf(l).includes(k)).length]).filter(([, n]) => n).map(([k, n]) => lackText(k, n)), ' · '),
      `${day} data-stop="${esc(bad[0].id)}"`, true) : tile('lack', 'עצירות שחסרים בהן פרטים', 'אין', 'לא חסר כלום ביום העבודה הבא', day));
  } else out.push(tile('next', 'יום העבודה הבא', 'אין יום מתוכנן', 'אפשר לבחור יום ביומן ולהוסיף לו עצירות', pick), tile('lack', 'עצירות שחסרים בהן פרטים', 'אין', 'אין יום מתוכנן', pick));

  const wait = waitDays(), n = sum(wait.map(d => S.days[d].wait)), first3 = wait.slice(0, 3).map(d => `${S.days[d].wait === 1 ? 'אחת' : S.days[d].wait} ליום ${wdShort(d)}`);
  out.splice(1, 0, n ? tile('certs', 'תעודות שמחכות לאישור', count(n), wait.length === 1 ? 'ל' + dmid(wait[0]) : parted(first3, ', ') + (wait.length > 3 ? ' ועוד' : ''), `data-act="approve" data-day="${wait[0]}"`)
    : none('certs', 'תעודות שמחכות לאישור', 'כל התעודות נבדקו', `data-act="approve" data-day="${nx ?? TODAY}"`));

  const open = openDays();
  out.push(open.length ? tile('open', 'ימים שעברו ועוד לא נסגרו', count(open.length), open.length === 1 ? `${dmid(open[0])}. נשאר לרשום מסירות ולסגור אותו.` : parted(names4(open.map(wdShort)).split(', '), ', '), `data-act="day" data-day="${open[0]}"`)
    : none('open', 'ימים שעברו ועוד לא נסגרו', 'כל ימי העבודה שעברו נסגרו', 'data-act="go" data-to="history"'));
  return { html: out.join(''), quiet: all && !n && !open.length && !(nx && T.legs.some(l => l.lacks.length)) };
}

function homeNeeds() {
  const row = (dot, title, sub, amt, attrs) => `<button type="button" ${attrs}><span class="dotc ${dot}"></span><div><b>${title}</b><small>${sub}</small></div>${amt ? `<span class="amt${dot === 'r' ? ' due' : ''}">${amt}</span>` : ''}${ic('chevL', 16)}</button>`;
  const need = [], un = unpaid(), inv = invDue();
  if (un.length) need.push(row('r', un.length === 1 ? 'לקוח אחד עוד לא שילם' : un.length + ' לקוחות עוד לא שילמו',
    names4(un.map(debtName)), S.owed ? nis(S.owed.cust) : '', 'data-act="go" data-to="collect" data-tab="cust"'));
  if (inv.length) need.push(row('', inv.length === 1 ? 'לקוח אחד ביקש חשבונית, והיא עוד לא נשלחה' : inv.length + ' לקוחות ביקשו חשבונית, והיא עוד לא נשלחה',
    names4(inv.map(who)), '', `data-act="invrow" data-id="${esc(inv[0].id)}"`));
  for (const c of [...S.coDebts].sort((a, b) => a.month - b.month || KEYS.indexOf(a.co) - KEYS.indexOf(b.co)))
    need.push(row('', c.got > 0 ? `${CO[c.co]} העבירה רק חלק מ${mnear(c.month)}` : `${CO[c.co]} עוד לא העבירה את ${mnear(c.month)}`,
      c.got > 0 ? `התקבלו ${nis(c.got)}, והסכום כאן הוא מה שנשאר` : 'גבייה מהחברה על חודש שנגמר', nis(c.amt), 'data-act="go" data-to="collect" data-tab="co"'));
  /* a tile says all of it when it is one day, and opens it. Of several days each has its own way in here */
  const wait = waitDays();
  if (wait.length > 1) for (const d of wait) need.push(row('b', `${many(S.days[d].wait, 'תעודה אחת מחכה', 'תעודות מחכות')} לאישור`, 'ל' + dmid(d), '', `data-act="approve" data-day="${d}"`));
  return need;
}

/* the nearest day that still has a stop to make: today, also while its route is under way, or a day to come */
const nextDay = () => planDays().find(d => dayStops(d).some(x => !x.done));
function homeNext(nx, T) {
  const p = planOf(nx), left = T.legs.filter(l => !byId(l.id).done), on = p.state === 'live';
  const head = [on && left.length < T.legs.length ? (left.length === 1 ? 'נשארה עצירה אחת' : `נשארו ${left.length} עצירות`) : stopsT(left.length), on ? 'המסלול התחיל' : 'יציאה ' + hm(T.dep)];
  head.push(finishT(T));
  return `<div class="fhead wrap">${dmid(nx)}<small>${head.join(' · ')}</small></div><div class="rows">`
    + left.slice(0, 5).map(l => { const x = byId(l.id); return `<button type="button" data-act="day" data-day="${nx}" data-stop="${esc(x.id)}"><span class="sn">${T.legs.indexOf(l) + 1}</span><div><b>${esc(who(x))}</b><small>${esc(x.addr)}${x.lat == null ? ' · ' + ({ ask: 'מחפש במפה…', fail: LACK.fail }[LOCATE.state(x)] ?? (GOOGLE.without() ? 'אין מיקום על המפה' : 'לא אותרה במפה')) : ''}</small></div><span class="hr${l.rough ? ' est' : ''}">${l.arr == null ? '' : hourT(l.arr, l.rough)}</span></button>`; }).join('')
    + `</div><div class="ffoot"><button type="button" class="lnk" data-act="day" data-day="${nx}">פתח את תכנון היום${ic('chevL', 14)}</button></div>`;
}

P.home = {
  html() {
    const m = monOf(TODAY), need = homeNeeds(), nx = nextDay(), T = nx && timesFor(nx, planOf(nx).order), now = homeNow(nx, T);
    drawnAs = null; if (nx) drewHours(nx, T);
    /* near the edges of a month, the next day and the last days are in the months beside it */
    const st = MONTHS_IN.state(addMon(m, -1), addMon(m, 1)), last = workDays().filter(d => !isPlan(d)).slice(-6).reverse();
    const more = st !== 'ok' && last.length < 6 ? `<tr><td colspan="7">${notIn(st)}</td></tr>` : '';
    return `<div class="page">
      <div class="ph hi"><div><div class="meta" title="${esc(S.settings.name)}">${esc(S.greeting)}, ${esc(S.settings.name)} · ${dlong(TODAY)}</div><h1>סקירה</h1></div>
        <div class="acts"><a class="btn" href="#tables">${ic('table', 16)}לטבלאות</a>${nx ? `<button type="button" class="btn pri" data-act="day" data-day="${nx}">${ic('route', 16)}תכנון ${dmid(nx)}</button>` : ''}</div></div>
      <section class="sec now"><header><h2>מה צריך לעשות עכשיו</h2></header><div class="kpis">${now.html}</div></section>
      ${AI.OFF ? '' : `<button type="button" class="askbar" data-act="ai">${ic('spark', 17)}<span>שאלה לעוזר, למשל: מי עוד לא שילם? כמה מגיע מפנטהאוז?</span><kbd>/</kbd></button>`}
      <div class="cols sec">
        <section><header><h2>דורש טיפול</h2></header><div class="frame rows">${need.join('') || (st === 'ok' ? `<div class="empty">${now.quiet ? 'אין במה לטפל. הכול סגור.' : 'אין עוד במה לטפל.'}</div>` : notIn(st))}</div></section>
        <section><header><h2>יום העבודה הבא</h2></header><div class="frame">${nx ? homeNext(nx, T) : st === 'ok' ? '<div class="empty">אין יום מתוכנן.</div>' : notIn(st)}</div></section>
      </div>
      <section class="sec"><header><h2>הימים האחרונים</h2><a class="lnk" href="#history">לכל הימים${ic('chevL', 14)}</a></header>
        <div class="frame"><table class="t">${DAYS_HEAD}<tbody>${last.map(dayRow).join('') + more || '<tr><td colspan="7"><div class="empty">אין עדיין ימים שעברו.</div></td></tr>'}</tbody></table></div></section>
    </div>`;
  },
  /* only the screen itself, so that what is typed in the search above stays */
  repaint() { keepFocus(() => { $('view').innerHTML = P.home.html(); }); },
};
/* Drawing again replaces the elements. The one that had the keyboard gets it back, by what a click on it does. */
function keepFocus(paint) {
  const v = $('view'), at = v.contains(document.activeElement) ? { ...document.activeElement.dataset } : null;
  const same = b => Object.keys(b.dataset).length === Object.keys(at).length && Object.keys(at).every(k => b.dataset[k] === at[k]);
  paint();
  /* a tile keeps its place (data-k), also when it opens something else now */
  if (at?.act) ([...v.querySelectorAll(`[data-act="${at.act}"]`)].find(same) ?? (at.k ? v.querySelector(`[data-act][data-k="${at.k}"]`) : null))?.focus({ preventScroll: true });
}
/* opens «לקוחות» on the customer who waits for an invoice, with the number and the «sent» cells selected */
ACT.invrow = b => {
  const x = byId(b.dataset.id);
  if (x) { const r = XL.rowOf(x.id) || 1; XL.open('cust', { m: monOf(x.day), r, c: 6, r2: r, c2: 7 }); }
};
