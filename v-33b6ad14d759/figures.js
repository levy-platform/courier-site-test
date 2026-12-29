'use strict';
/* ---------- נתונים ---------- */
const niceMax = v => { const p = 10 ** Math.floor(Math.log10(v)), n = v / p, m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 8 ? 8 : 10; return [m * p, m === 5 || m === 10 ? 5 : 4]; };
/* whole percents that always come to 100: what rounding down left over goes to the largest remainders */
function percents(vals, all) {
  if (!(all > 0) || vals.some(v => v < 0)) return vals.map(() => 0);
  const raw = vals.map(v => v / all * 100), out = raw.map(Math.floor), left = Math.round(sum(raw)) - sum(out);
  raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => out[i]++);
  return out;
}
const openFor = d => { const n = dayDiff(TODAY, d); return n <= 0 ? 'מהיום' : n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : daysT(n); };
const barList = rows => { const top = Math.max(1, ...rows.map(r => r[1])); return `<div class="blist">${rows.map(([n, v, text]) => `<div class="bl"><span>${esc(n)}</span><span class="tr"><i style="width:${Math.max(0, v) / top * 100}%"></i></span><span class="v">${text}</span></div>`).join('')}</div>`; };
const liveOn = d => dayStops(d).filter(live).length;
/* what one day of the chart says, to the pointer and to a screen reader */
function dayWords(d) {
  const n = liveOn(d), money = nis(allTotal(d));
  return !n ? (allTotal(d) ? money : 'בלי אספקות') : U.bi.m === 'cnt' ? delT(n) + ' · ' + money : money + ' · ' + delT(n);
}
function dayChart(m) {
  /* Tab stops at the chart once, and the arrows go through its days */
  const cnt = U.bi.m === 'cnt', days = monDays(m), val = d => Math.max(0, cnt ? liveOn(d) : allTotal(d)), first = days.find(val) ?? days[0];
  const [max, div] = niceMax(Math.max(cnt ? 4 : 1, ...days.map(val))); // under 4 deliveries the lines would fall on halves
  return `<div class="chart"><div class="plot">${[...Array(div + 1)].map((_, i) => `<div class="gl" style="bottom:${i / div * 100}%"><span>${fmt(max / div * i)}</span></div>`).join('')}
      <div class="bars" id="bars" role="group" aria-label="${cnt ? 'אספקות' : 'הכנסה'} לפי יום. החיצים עוברים בין הימים.">${days.map(d => `<div class="bw" data-d="${d}" role="img" tabindex="${d === first ? 0 : -1}" aria-label="${dmid(d)}: ${dayWords(d)}"><div class="bar" style="height:${val(d) / max * 100}%${val(d) ? ';min-height:2px' : ''}"></div></div>`).join('')}</div></div>
    <div class="xl" aria-hidden="true">${days.map(d => `<span>${dayD(d)}</span>`).join('')}</div></div>`;
}
P.data = {
  html() {
    const m = shownMon(), gap = monGap(m), now = m === monOf(TODAY), wd = gap ? [] : workDays(m), last = wd.at(-1);
    const head = `<div class="page"><div class="ph"><div><div class="meta">${mtitle(m)}${now && last ? `, עד ${dshort(last)}` : ''}</div><h1>נתונים</h1></div>${monNav(m)}</div>`;
    if (LOCK.on()) return head + LOCK.panel('המסך הזה כולו סכומים, ולכן הוא מוצג רק אחרי הסיסמה.') + '</div>';
    if (gap) return head + gap + '</div>';
    const dn = S.d.filter(x => x.done && monOf(x.day) === m), lv = dn.filter(live), fails = dn.filter(x => x.fail).length, rev = allTotal(m), recv = total('recv', m), un = S.debts, cnt = U.bi.m === 'cnt', table = U.bi.view === 'table'; // the table has both, so it needs no choice between them
    const none = `<div class="empty">אין אספקות ב${mtitle(m)}.</div>`;
    const srcs = [['לקוחות פרטיים', recv], ...KEYS.map(k => [CO[k], total(k, m)])], pc = percents(srcs.map(s => s[1]), rev);
    const ways = waysRows(m), by = {};
    for (const x of lv) { const c = x.city || 'כתובת בלי עיר'; by[c] = (by[c] || 0) + 1; }
    const cities = Object.entries(by).sort((a, b) => b[1] - a[1]), rest = cities.splice(6);
    const more = rest.length ? `<div class="ffoot meta">ועוד ${delT(sum(rest.map(c => c[1])))} ב${rest.length === 1 ? esc(rest[0][0]) : '-' + rest.length + ' ערים אחרות'}</div>` : '';
    /* how much is owed by age comes added up from the engine (S.debtSums); until it does, the list below stands alone */
    const ages = un.length && S.debtSums ? barList([...S.debtSums].sort((a, b) => b.from - a.from).map(a => [a.to == null ? `${daysT(a.from)} ומעלה` : a.from ? `${a.from} עד ${daysT(a.to)}` : `עד ${daysT(a.to)}`, a.amt, `${nis(a.amt)}<small> · ${delT(a.n)}</small>`])) : '';
    return `${head}
      <div class="kpis">
        <div class="kpi"><small>הכנסה ב${mname(m)}</small><b>${nis(rev)}</b><span>${nis(recv)}&nbsp;מלקוחות · ${nis(coTotal(m))}&nbsp;מפנטהאוז</span></div>
        <div class="kpi"><small>ממוצע ליום עבודה</small><b>${wd.length ? nis(Math.round(rev / wd.length)) : '—'}</b><span>${many(wd.length, 'יום עבודה אחד', 'ימי עבודה')}</span></div>
        <div class="kpi"><small>ממוצע לאספקה</small><b>${lv.length ? nis(Math.round(rev / lv.length)) : '—'}</b><span>${delT(lv.length)}</span></div>
        <div class="kpi"><small>אספקות שנכשלו</small><b>${fails}</b><span>${dn.length ? `${Math.round(fails / dn.length * 100)}% מתוך ${many(dn.length, 'עצירה אחת שהסתיימה', 'עצירות שהסתיימו')}` : 'אין עצירות'}</span></div>
      </div>
      <section class="sec"><div class="frame"><div class="fhead">${table ? 'לפי יום' : cnt ? 'אספקות לפי יום' : 'הכנסה לפי יום'}<small>${table ? 'כל ימי העבודה של החודש' : cnt ? 'אספקות שנמסרו, בלי מה שנכשל' : 'לקוחות וחברות יחד, בשקלים'}</small><span class="grow"></span>
          ${table ? '' : `<span class="seg">${[['rev', 'הכנסה'], ['cnt', 'אספקות']].map(([v, l]) => `<button type="button" data-act="bim" data-v="${v}" aria-pressed="${v === U.bi.m}">${l}</button>`).join('')}</span>`}
          <span class="seg">${[['chart', 'גרף'], ['table', 'טבלה']].map(([v, l]) => `<button type="button" data-act="biview" data-v="${v}" aria-pressed="${v === U.bi.view}">${l}</button>`).join('')}</span></div>
        ${!wd.length ? none : table ? `<table class="t">${DAYS_HEAD}<tbody>${wd.map(pastRow).join('')}</tbody></table>` : dayChart(m)}</div></section>
      <div class="cols sec" style="grid-template-columns:1fr 1fr">
        <section><header><h2>לפי מקור</h2><p>מי משלם</p></header><div class="frame">${barList(srcs.map(([n, v], i) => [n, v, `${nis(v)}<small> · ${pc[i]}%</small>`]))}</div>
          <header style="margin-top:24px"><h2>לפי אמצעי תשלום</h2><p>מה שהתקבל מלקוחות פרטיים</p></header><div class="frame">${ways.length ? barList(ways) : `<div class="empty">לא התקבל תשלום מלקוחות ב${mtitle(m)}.</div>`}</div></section>
        <section><header><h2>לפי עיר</h2><p>איפה היו האספקות</p></header><div class="frame">${cities.length ? barList(cities.map(([n, v]) => [n, v, v === 1 ? '<small>אספקה אחת</small>' : `${v}<small> אספקות</small>`])) + more : none}</div></section>
      </div>
      <section class="sec"><header><h2>חובות לפי גיל</h2><p>נכון להיום, מהישן לחדש</p><button type="button" class="lnk" data-act="go" data-to="collect" data-tab="cust">לגבייה${ic('chevL', 14)}</button></header>
        <div class="frame">${un.length ? `${ages}<table class="t"><thead><tr><th>לקוח</th><th>תאריך</th><th>פתוח כבר</th><th class="num">סכום</th></tr></thead><tbody>${[...un].sort((a, b) => a.day - b.day).map(x => `<tr class="go" tabindex="0" data-act="day" data-day="${x.day}" data-stop="${esc(x.stop)}"><td><b>${esc(debtName(x))}</b></td><td>${dyear(x.day)}</td><td>${openFor(x.day)}</td><td class="num due">${nis(x.amt)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">אין חוב פתוח.</div>'}</div></section>
      <p class="note">כל מספר כאן מחושב מאותן שורות שב«טבלאות». שינוי בטבלה משנה גם את הנתונים האלה.</p></div>`;
  },
  mount() {
    monMount(shownMon());
    const b = $('bars');
    if (!b) return;
    const show = (w, at) => { const d = +w.dataset.d; tip(`<b>${dshort(d)}</b> · יום ${WEEKDAYS[wdi(d)]}<br>${dayWords(d)}`, at); };
    b.onmousemove = e => { if (PHONE.matches) return; const w = e.target.closest('.bw'); if (w) show(w, e); else tip(null); };
    b.onmouseleave = () => { if (!PHONE.matches) tip(null); }; // a finger that was lifted leaves the label, to be read
    const above = w => { const r = w.getBoundingClientRect(), bar = w.firstElementChild.getBoundingClientRect(); show(w, { clientX: r.left + r.width / 2, clientY: bar.top }); };
    /* a finger sees it above the bar and not under itself. It can also slide along the bars, which are narrower than it */
    if (PHONE.matches) b.onpointerdown = b.onpointermove = e => {
      const r = b.getBoundingClientRect(), all = b.children, w = all[Math.max(0, Math.min(all.length - 1, Math.floor((e.clientX - r.left) / r.width * all.length)))];
      if (e.type === 'pointerdown' || e.pressure) { w.focus({ preventScroll: true }); above(w); }
    };
    if (PHONE.matches) {
      b.onmousedown = e => e.preventDefault(); // it comes after the finger, and would take the focus away
      $('view').onscroll = () => tip(null); // the label does not move with the chart
    }
    /* the keyboard sees the same label, above the bar of the day it stands on */
    b.addEventListener('focusin', e => above(e.target));
    b.addEventListener('focusout', () => tip(null));
    b.onkeydown = e => {
      const all = [...b.children], i = all.indexOf(e.target), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
      if (to == null) return;
      e.preventDefault();
      const w = all[to];
      if (w) { e.target.tabIndex = -1; w.tabIndex = 0; w.focus(); }
    };
  },
  repaint() { paintPage(P.data); },
};
ACT.bim = b => { U.bi.m = b.dataset.v; P.data.repaint(); };
ACT.biview = b => { U.bi.view = b.dataset.v; P.data.repaint(); };
