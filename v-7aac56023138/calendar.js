'use strict';
/* ---------- יומן ---------- */
/* what a day says in its square: how many stops, the hour or the sum, and what is left to do there.
   An hour of today that passed counts from now, as on the day itself (rule 21) */
function calBody(day) {
  const i = dayInfo(day), ds = dayStops(day), wait = i?.wait || 0;
  /* a press on these words opens the approval, and anywhere else in the square the day */
  const toCerts = text => `<span class="tocerts" data-act="approve" data-day="${day}">${text}</span>`;
  if (moneyDay(day)) return `<span class="l2">${nis(dayTotal(day))}</span><span class="l3 cl">${MONEY_DAY}${wait ? ' · ' + toCerts(wait + ' לאישור') : ''}</span>`;
  if (!ds.length) return wait ? `<span class="l3 pl">${toCerts(many(wait, 'תעודה אחת', 'תעודות') + ' לאישור')}</span>` : '';
  const { state, dep } = planOf(day), leaves = state === 'plan' ? hm(leaveAt(day)) : dep, u = unpaid().filter(x => x.day === day).length, plan = isPlan(day);
  const [cls, text] = state === 'plan' ? ['pl', 'מתוכנן'] : state === 'live' ? ['pl', 'המסלול התחיל'] : state === 'open' ? ['op', 'עוד לא נסגר']
    : u ? ['un', u === 1 ? 'לקוח אחד לא שילם' : u + ' לא שילמו'] : ['cl', 'סגור'];
  return `<span class="l1">${stopsT(ds.length)}</span><span class="l2">${plan ? 'יציאה ' + leaves : ds.some(x => x.done) ? nis(dayTotal(day)) : 'לא נרשמו מסירות'}</span>`
    + `<span class="l3 ${cls}">${text}${wait ? ' · ' + toCerts(wait + ' לאישור') : ''}</span>`;
}
P.calendar = {
  html() {
    const m = U.cal.m, st = MONTHS_IN.state(m), cells = [];
    if (st === 'ok') {
      for (let i = 0; i < wdi(m * 100 + 1); i++) cells.push('<div class="cd out"></div>');
      for (const d of monDays(m)) {
        const n = dayStops(d).length, text = calBody(d);
        cells.push(`<button type="button" class="cd${wdi(d) >= 5 ? ' we' : ''}" data-act="day" data-day="${d}"${d === TODAY ? ' aria-current="date"' : ''} aria-label="${dmid(d)}${n ? ', ' + stopsT(n) : ''}"><span class="n${d === TODAY ? ' td' : ''}">${dayD(d)}</span>${text}</button>`);
      }
      while (cells.length % 7) cells.push('<div class="cd out"></div>');
    }
    return `<div class="page">
      <div class="ph"><div><div class="meta">${Math.floor(m / 100)}</div><h1>${mname(m)}</h1></div>
        <div class="acts"><button type="button" class="btn" data-act="upload">${ic('up', 16)}העלאת תעודות</button><button type="button" class="ib" data-act="calgo" data-v="-1" aria-label="החודש הקודם">${ic('chevR')}</button>
          <button type="button" class="btn sm" data-act="calgo" data-v="0">היום</button>
          <button type="button" class="ib" data-act="calgo" data-v="1" aria-label="החודש הבא">${ic('chevL')}</button></div></div>
      <div class="cal"${st === 'wait' ? ' aria-busy="true"' : ''}><div class="wk">${WEEKDAYS.map(w => `<span>${w}</span>`).join('')}</div>${st === 'ok' ? `<div class="gr">${cells.join('')}</div>` : notIn(st)}</div>
      <p class="note">לחיצה על יום פותחת אותו: יום שעבר לצפייה או לרישום מסירות וסגירה, יום שעוד לא הגיע לתכנון. כמו באפליקציה, אפשר לפתוח כל תאריך ולהוסיף לו עצירות, גם יום שעבר, כל עוד הוא לא נסגר. תעודות אפשר גם לגרור מהמחשב ישר ליום שלהן.</p>
    </div>`;
  },
  repaint() { keepFocus(() => { $('view').innerHTML = P.calendar.html(); }); },
};
ACT.calgo = b => { const v = +b.dataset.v; go('calendar', { cal: { m: v ? addMon(U.cal.m, v) : monOf(TODAY) } }); };
