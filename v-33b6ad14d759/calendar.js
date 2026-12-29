'use strict';
/* ---------- יומן ---------- */
/* what a day says in its square: how many stops, the hour or the sum, and what is left to do there.
   An hour of today that passed counts from now, as on the day itself (rule 21) */
function calSays(day) {
  const i = dayInfo(day), ds = dayStops(day), wait = i?.wait || 0;
  if (moneyDay(day)) return { n: 0, wait, sum: nis(dayTotal(day)), cls: 'cl', text: MONEY_DAY };
  if (!ds.length) return { n: 0, wait };
  const { state, dep } = planOf(day), leaves = state === 'plan' ? hm(leaveAt(day)) : dep, u = unpaid().filter(x => x.day === day).length, plan = isPlan(day);
  const [cls, text] = state === 'plan' ? ['pl', 'מתוכנן'] : state === 'live' ? ['pl', 'המסלול התחיל'] : state === 'open' ? ['op', 'עוד לא נסגר']
    : u ? ['un', u === 1 ? 'לקוח אחד לא שילם' : u + ' לא שילמו'] : ['cl', 'סגור'];
  const sum = !plan && ds.some(x => x.done) ? nis(dayTotal(day)) : '';
  return { n: ds.length, wait, sum, fact: plan ? 'יציאה ' + leaves : sum ? '' : 'לא נרשמו מסירות', cls, text };
}
function calBody(day) {
  const { n, wait, sum, fact, cls, text } = calSays(day);
  /* a press on these words opens the approval, and anywhere else in the square the day */
  const toCerts = text => `<span class="tocerts" data-act="approve" data-day="${day}">${text}</span>`;
  if (!text) return wait ? `<span class="l3 pl">${toCerts(many(wait, 'תעודה אחת', 'תעודות') + ' לאישור')}</span>` : '';
  return `${n ? `<span class="l1">${stopsT(n)}</span>` : ''}<span class="l2">${sum || fact}</span><span class="l3 ${cls}">${text}${wait ? ' · ' + toCerts(wait + ' לאישור') : ''}</span>`;
}
/* A phone's square has room for the day and the number of its stops. What is left to do there is a dot, in the colors
   of the rows under the month, and those rows have the words. */
function calDots(day) {
  const { n, wait, cls } = calSays(day);
  return `<span class="c${cls === 'pl' ? ' pl' : ''}">${n || ''}</span><span class="dots">${cls === 'un' || cls === 'op' ? `<i class="${cls}"></i>` : ''}${wait ? '<i class="wt"></i>' : ''}</span>`;
}
/* the days of the month that have something in them, one under the other, as in the app */
function calList(m) {
  return monDays(m).map(d => {
    const { n, wait, sum, fact, cls, text } = calSays(d);
    if (!text && !wait) return '';
    const st = text && `<span class="st${{ pl: ' blue', op: ' att', un: ' bad due' }[cls] ?? ''}">${text}</span>`;
    return (text ? `<button type="button" data-act="day" data-day="${d}"${d === TODAY ? ' aria-current="date"' : ''}><div><b>${dmid(d)}</b><small>${[n ? stopsT(n) : '', fact].filter(Boolean).join(' · ')}</small></div><span class="end">${sum ? `<b>${sum}</b>` : ''}${st}</span></button>` : '')
      + (wait ? `<button type="button" data-act="approve" data-day="${d}"><span class="dotc b"></span><div><b>${many(wait, 'תעודה אחת', 'תעודות')} לאישור</b><small>${dmid(d)}</small></div>${ic('chevL', 16)}</button>` : '');
  }).join('');
}
P.calendar = {
  html() {
    const m = U.cal.m, st = MONTHS_IN.state(m), cells = [], small = PHONE.matches, list = small && st === 'ok' && calList(m);
    if (st === 'ok') {
      for (let i = 0; i < wdi(m * 100 + 1); i++) cells.push('<div class="cd out"></div>');
      for (const d of monDays(m)) {
        const n = dayStops(d).length, text = small ? calDots(d) : calBody(d), says = small && calSays(d);
        cells.push(`<button type="button" class="cd${wdi(d) >= 5 ? ' we' : ''}" data-act="day" data-day="${d}"${d === TODAY ? ' aria-current="date"' : ''} aria-label="${dmid(d)}${n ? ', ' + stopsT(n) : ''}${says ? [says.text, says.wait && says.wait + ' לאישור'].filter(Boolean).map(t => ', ' + t).join('') : ''}"><span class="n${d === TODAY ? ' td' : ''}">${dayD(d)}</span>${text}</button>`);
      }
      while (cells.length % 7) cells.push('<div class="cd out"></div>');
    }
    return `<div class="page">
      <div class="ph"><div><div class="meta">${Math.floor(m / 100)}</div><h1>${mname(m)}</h1></div>
        <div class="acts"><button type="button" class="btn" data-act="upload">${ic('up', 16)}העלאת תעודות</button><button type="button" class="ib" data-act="calgo" data-v="-1" aria-label="החודש הקודם">${ic('chevR')}</button>
          <button type="button" class="btn sm" data-act="calgo" data-v="0">היום</button>
          <button type="button" class="ib" data-act="calgo" data-v="1" aria-label="החודש הבא">${ic('chevL')}</button></div></div>
      <div class="cal"${st === 'wait' ? ' aria-busy="true"' : ''}><div class="wk">${WEEKDAYS.map(w => `<span>${w}</span>`).join('')}</div>${st === 'ok' ? `<div class="gr">${cells.join('')}</div>` : notIn(st)}</div>
${list ? `      <div class="frame rows cdl">${list}</div>\n` : ''}      <p class="note">לחיצה על יום פותחת אותו: יום שעבר לצפייה או לרישום מסירות וסגירה, יום שעוד לא הגיע לתכנון. כמו באפליקציה, אפשר לפתוח כל תאריך ולהוסיף לו עצירות, גם יום שעבר, כל עוד הוא לא נסגר.${PHONE.matches ? ' נקודה כתומה: היום עוד לא נסגר. אדומה: לקוח עוד לא שילם. כחולה: תעודות לאישור.' : ' תעודות אפשר גם לגרור מהמחשב ישר ליום שלהן.'}</p>
    </div>`;
  },
  repaint() { keepFocus(() => { $('view').innerHTML = P.calendar.html(); }); },
};
ACT.calgo = b => { const v = +b.dataset.v; go('calendar', { cal: { m: v ? addMon(U.cal.m, v) : monOf(TODAY) } }); };
