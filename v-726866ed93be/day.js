'use strict';
/* ---------- יום: תכנון של יום שעוד לא הגיע, וצפייה ביום שעבר ----------
   The forms of this screen (add, remove, move, address, certificates that wait) are in dayforms.js. */

/* ---- the order that is shown: the plan's, or the one that was proposed and not approved ----
   A stop may be added, removed or finished meanwhile, here or on the phone, so a proposal is always read through these. */
const planOrder = day => driven(planOf(day).order);
function dayOrder(day) {
  const cur = planOrder(day), p = U.props[day];
  if (!p) return cur;
  const kept = p.order.filter(id => cur.includes(id)), more = cur.filter(id => !kept.includes(id)), isLast = id => byId(id).pin === 'last';
  /* a stop that came meanwhile stands before what is «אחרון», as it does in the day itself */
  const end = kept.findLastIndex(id => !isLast(id)) + 1;
  return driven([...kept.slice(0, end), ...more.filter(id => !isLast(id)), ...kept.slice(end), ...more.filter(isLast)]);
}
const propOf = day => !isPlan(day) || dayOrder(day).join() === planOrder(day).join() ? null : U.props[day];
/* was: the order of the day that the mover saw when the proposal began. The engine compares it with the order of now (rule 46). */
function setPending(day, order) { if (driven(order).join() === planOrder(day).join()) delete U.props[day]; else U.props[day] = { order, kind: 'manual', was: propOf(day)?.was ?? planOrder(day) }; }
/* every day keeps its own order until it is approved or given up */
const propDays = () => Object.keys(U.props).map(Number).filter(propOf);
/* What «סדר מסלול» sorted by. When any of it changed since, the order still waits, and is not called the proposed one any more. */
const sortedBy = day => { const p = planOf(day); return [p.dep, p.stopMin, p.start, p.end, S.settings.home, ...dayStops(day).map(x => [x.id, x.lat, x.lon, x.stopMin, x.pin, x.told, x.done].join()).sort()].join('|'); };

/* «ראשון» and «אחרון» that a new order does not keep: approving it takes them off, by the app's rule. */
function pinsLost(order) {
  const open = order.map(byId).filter(x => !x.done), end = [...open].reverse();
  const off = (list, pin) => list.filter((x, i) => x.pin === pin && list.slice(0, i).some(o => o.pin !== pin));
  return [...off(open, 'first'), ...off(end, 'last')];
}

/* ---- drive times: asked when the day is opened, on «עדכון עכשיו», and after a change of the route (rule 21) ---- */
let loads = 0, loading = false, askedFor = '', shownDay = 0;
const wayKey = day => { const way = o => { const w = wayOf(day, o); return [w.stopMin, ...w.points.map(p => [p?.lat, p?.lon, p?.stopMin])]; };
  return [day, planOf(day).dep, way(planOrder(day)), propOf(day) ? way(dayOrder(day)) : ''].join('|'); };
/* A day that passed without leaving has no traffic to ask about. A route that left goes on after midnight (rule 24). */
const asksGoogle = day => GOOGLE.hasKey() && (day >= TODAY || planOf(day).state === 'live');
async function loadTimes(o) {
  const day = U.day, mine = ++loads;
  askedFor = wayKey(day); loading = false;
  if (!asksGoogle(day) || !isPlan(day) || !dayStops(day).length) return;
  loading = true; paintUpdated();
  let done = 0;
  /* a proposal is measured against the order of now, so both are needed */
  for (const order of propOf(day) ? [planOrder(day), dayOrder(day)] : [planOrder(day)]) {
    const w = wayOf(day, order), got = await TRAVEL.load(w.points, w.at, w.stopMin, o);
    if (mine !== loads) return;
    if (!got) break;   /* something newer asked meanwhile, and its answer is not for this screen */
    done++;
  }
  loading = false;
  done ? soon() : paintUpdated();
}
function updatedHtml(sure) {
  if (loading) return 'מעדכן זמנים…';
  const at = TRAVEL.status().at, d = at && ofDate(at);
  return (sure && at ? `זמנים עודכנו ${d === ofDate(new Date()) ? '' : dshort(d) + ' '}${pad(at.getHours())}:${pad(at.getMinutes())}` : 'זמנים משוערים')
    + (asksGoogle(U.day) ? ' · <button type="button" class="lnk" data-act="retime">עדכון עכשיו</button>' : '');
}
const paintUpdated = () => { const e = $('d-upd'); if (e) e.innerHTML = updatedHtml(false); };

/* ---- words ---- */
const LOST = 'הכתובת לא אותרה';
const PIN = { first: 'ראשון', last: 'אחרון' };   /* where the mover put the stop, in the app; a sort keeps it there */
const cosOf = x => KEYS.filter(k => k in (x.cos || {}) || k === x.co);
const coChips = x => cosOf(x).map(k => `<span class="chip">${CO[k]}</span>`).join('');
const coLines = x => cosOf(x).map(k => `<div>${x.cos?.[k] ? nis(x.cos[k]) + ' · ' : ''}${CO[k]}</div>`).join('');
const certChip = x => x.cert ? `<span class="chip"><span class="k-${x.kind}">${KIND[x.kind]} ${esc(x.cert)}</span></span>` : '';
const certLink = x => x.certId ? `<button type="button" class="lnk" data-act="viewcert" data-id="${esc(x.id)}">צפייה בתעודה</button>` : '';
const driveT = l => l.drive == null ? '' : l.drive + ' דק׳ נסיעה';
const placeOf = key => PLACE[key] ?? { name: 'לא נבחרה נקודה', ic: 'house', lat: null, lon: null };
const dayWord = day => day === TODAY ? 'היום' : day === addDays(TODAY, 1) ? 'מחר' : (wdi(day) === 6 ? 'בשבת ' : 'ביום ' + WEEKDAYS[wdi(day)] + ' ') + dshort(day);
/* The mover sends it the evening before. The hours are a range of two hours from the arrival (rule 10). */
/* The greeting is by the hour the message is opened, as in the app (sameDayGreeting). A message for another day is one for the evening before. */
function greetingFor(day, h = new Date().getHours()) { return day !== TODAY || h < 5 || h >= 17 ? 'ערב טוב' : h < 12 ? 'בוקר טוב' : 'צהריים טובים'; }
function eveningText(x, arr) {
  const from = hm(arr), to = hm(arr + 120), v = { greeting: greetingFor(x.day), day: dayWord(x.day), from, to, address: x.addr, name: x.name, when: dayWord(x.day), window: from + ' ל-' + to };
  /* a text without the day says «מחר», and that is true only for tomorrow */
  const own = S.settings.evening, text = /\{(when|day)\}/.test(own) ? own : own.replace(/(?<![א-ת])מחר(?![א-ת])/, '{when}');
  return text.replace(/\{(\w+)\}/g, (all, k) => v[k] ?? all);
}

function navHtml(day, chip) {
  const all = withStops(), prev = all.filter(d => d < day).pop(), next = all.find(d => d > day);
  return `<div class="meta"><button type="button" class="ib" data-act="day" data-day="${prev ?? ''}" aria-label="היום הקודם שיש בו עצירות" ${prev ? '' : 'disabled'}>${ic('chevR')}</button>
    <span>${dlong(day)}</span><button type="button" class="ib" data-act="day" data-day="${next ?? ''}" aria-label="היום הבא שיש בו עצירות" ${next ? '' : 'disabled'}>${ic('chevL')}</button>
    <span class="grow"></span>${chip}</div>`;
}
const papersHtml = n => n ? `<div class="wait">${ic('info', 16)}<b>${many(n, 'תעודה אחת מחכה', 'תעודות מחכות')} לאישור</b><button type="button" class="lnk" data-act="approve">לאישור</button></div>` : '';

function panelHtml(day) {
  const ds = dayStops(day), plan = isPlan(day), sel = U.stop && byId(U.stop);
  if (sel && sel.day === day) return plan && !sel.done ? stopPlanHtml(sel) : stopPastHtml(sel);
  /* a month that did not arrive yet is never shown as a day with nothing in it */
  const gap = ds.length ? '' : MONTHS_IN.gap(monOf(day));
  if (gap) return `<div class="dp-h">${navHtml(day, '')}</div><div class="dp-b">${gap}</div>`;
  return plan ? planHtml(day, ds) : pastHtml(day, ds);
}

/* ---- a day that passed ---- */
function money(x) {
  /* money that was written for a stop that failed is in the sums of the day, so it shows */
  if (x.fail) return [['נכשלה', ...x.priv || x.coAmt ? money({ ...x, fail: false }).slice(0, 1) : []].join(' · '), true];
  if (x.priv) return x.paid ? [nis(x.priv)] : x.got > 0 ? [`${nis(x.got)} מתוך ${nis(x.priv)}`, 'due'] : [nis(x.priv) + ' · לא שולם', 'due'];
  return [x.coAmt ? nis(x.coAmt) + (cosOf(x).length > 1 ? ' לחברות' : ' לחברה') : ''];
}
/* a stop that is finished has the hour it really ended, and no other. One that was written down later has none. */
function doneRow(x, i) {
  const [text, bad] = x.done ? money(x) : ['לא נרשמה מסירה', true];
  return `<div class="srow${U.hov === x.id ? ' hov' : ''}" data-act="stop" data-id="${esc(x.id)}" tabindex="0" role="button">
    <span class="sn${x.fail ? ' fail' : x.done ? ' done' : ''}">${i + 1}</span><div class="sm"><b>${esc(who(x))}</b><small>${esc(x.addr)}</small></div>
    <div class="se"><b>${x.done && x.t ? hm(x.t) : '—'}</b><small${bad ? ` class="${bad === 'due' ? bad : 'un'}"` : ''}>${text}</small></div></div>`;
}
/* the overview says it in these words too (home.js) */
const unclosedHtml = ds => `<div class="sub">היום עוד לא נסגר. ${ds.every(x => x.done) ? 'סוגרים אותו באפליקציה, ב«סיום».' : 'רושמים מסירות וסוגרים אותו באפליקציה, ב«סיום».'}</div>`;
const pastOrder = day => { const p = planOf(day).order; return driven([...p, ...dayStops(day).map(x => x.id).filter(id => !p.includes(id))]); };
function pastHtml(day, ds) {
  const open = planOf(day).state === 'open', typed = moneyDay(day);
  return `<div class="dp-h">${navHtml(day, !ds.length ? '' : open ? '<span class="chip r">לא נסגר</span>' : '<span class="chip">סגור</span>')}<div class="ttl"><h1>${ds.length ? stopsT(ds.length) : 'אין אספקות ביום הזה'}</h1></div>
      <div class="sub">${ds.length || typed ? `התקבלו ${nis(total('recv', day))} מלקוחות · ${nis(coDay(day))} לפנטהאוז${typed ? '. הסכום נכתב בטבלאות, בלי אספקה.' : ''}` : 'היום עבר, ולא נרשמו בו עצירות.'}</div>
      ${ds.length && open ? unclosedHtml(ds) : ''}<div class="gap"></div></div>
    <div class="dp-b" id="dp-b">${papersHtml(planOf(day).wait)}${pastOrder(day).map((id, i) => doneRow(byId(id), i)).join('')}</div>
    ${ds.length || typed ? `<div class="dp-f"><button type="button" class="btn" data-act="xlday">${ic('table', 16)}הצג את היום ב«תזרים»</button></div>` : ''}`;
}

/* ---- a day that is planned, or a route that is under way ---- */
function planHtml(day, ds) {
  const p = planOf(day), prop = propOf(day), order = dayOrder(day), live = p.state === 'live', ended = ds.filter(x => x.done).length;
  const [base, T] = prop ? compareOrders(day, planOrder(day), order) : [null, timesFor(day, order)];
  let sub = 'עוד לא תוכנן';
  if (ds.length) sub = `${live ? `${ended} מתוך ${ds.length} הסתיימו` : `יציאה ${hm(T.dep)}`} · ${T.finish == null ? 'שעת הסיום לא ידועה' : `סיום משוער ${hm(T.finish)}`}${T.whole ? ` · ${T.kms} ק״מ` : ''}`;
  return `<div class="dp-h">${navHtml(day, !ds.length ? '' : `<span class="chip b">${live ? 'המסלול פעיל' : 'מתוכנן'}</span>`)}<div class="ttl"><h1>${ds.length ? stopsT(ds.length) : 'יום ריק'}</h1></div>
      <div class="sub">${sub}</div>${ds.length && ended === ds.length ? unclosedHtml(ds) : ''}
      <div class="dp-t">${tabsH('dtab', U.dtab === 'times' ? 'times' : 'stops', [['stops', 'עצירות'], ['times', 'יציאה וזמנים']])}${ds.length ? `<span id="d-upd">${updatedHtml(T.sure)}</span>` : ''}</div></div>
    <div class="dp-b" id="dp-b">${U.dtab === 'times' ? timesHtml(day, p, live) : papersHtml(p.wait) + (prop ? propHtml(day, prop, base, T) : '') + (ds.length ? stopsHtml(p, order, T, ended)
      : '<div class="empty">אין עדיין עצירות ביום הזה.<br>אפשר להוסיף עצירה כאן, או להעלות תעודות מהטלפון.</div>')}</div>
    <div class="dp-f"><button type="button" class="btn pri" data-act="sort" ${ds.length - ended < 2 ? 'disabled' : ''}>${ic('route', 16)}סדר מסלול</button><button type="button" class="btn" data-act="addstop">${ic('plus', 16)}הוסף עצירה</button></div>`;
}
function timesHtml(day, p, live) {
  const opt = (v, label, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`, home = !!S.settings.home, off = live ? ' disabled' : '';
  const ends = [['home', home ? PLACE.home.name : 'העצירה האחרונה'], ...['udim', 'rishpon'].map(k => [k, PLACE[k].name + (home ? ', ואז הביתה' : '')])];
  return `<div class="form">
    <label for="p-dep">שעת יציאה<input class="inp" type="text" id="p-dep" inputmode="numeric" maxlength="5" autocomplete="off" dir="ltr" style="text-align:right" value="${esc(p.dep)}"${off}>${leaveAt(day) !== toMin(p.dep) ? `<span class="hint">השעה ${esc(p.dep)} כבר עברה, ולכן הזמנים נספרים מעכשיו.</span>` : ''}</label>
    <label for="p-stop">זמן בכל עצירה, בדקות<input class="inp" type="number" id="p-stop" min="5" max="180" step="5" value="${p.stopMin}"><span class="hint">לעצירה מסוימת אפשר לקבוע זמן אחר, בתוך העצירה.</span></label>
    <label for="p-start">נקודת התחלה<select class="inp" id="p-start"${off}>${PLACE[p.start] ? '' : '<option value="" selected disabled>לא נבחרה נקודה</option>'}${[...new Set(['udim', 'rishpon', ...(home ? ['home'] : []), ...(PLACE[p.start] ? [p.start] : [])])].map(k => opt(k, PLACE[k].name, p.start)).join('')}</select></label>
    <label for="p-end">נקודת סיום<select class="inp" id="p-end">${ends.map(([k, label]) => opt(k, label, p.end || 'home')).join('')}</select></label>
    <p class="hint">${live ? 'המסלול כבר יצא לדרך, ולכן שעת היציאה ונקודת ההתחלה לא משתנות.'
      : `${GOOGLE.hasKey() ? 'זמני הנסיעה מגיעים מ-Google לפי הפקקים בשעת היציאה, כמו באפליקציה.' : 'הזמנים משוערים, לפי מרחק.'} ביום עצמו, «התחל» בטלפון יוצא תמיד מהמיקום ומהשעה האמיתיים.`}</p></div>`;
}
/* Every place of the way ahead is known, and only the one that the route left from is not. */
const leftFrom = day => { const [from, ...way] = wayOf(day, planOrder(day)).points; return planOf(day).state === 'live' && !TRAVEL.placed(from) && way.every(TRAVEL.placed); };
function propHtml(day, prop, base, T) {
  const best = prop.kind === 'best' && prop.by === sortedBy(day), title = best ? 'סדר מוצע' : 'סדר חדש', dm = base.mins - T.mins, dk = base.kms - T.kms;
  const eff = !T.known ? '' : dm > 0 ? `: חוסך ${dm === 1 ? 'דקת נסיעה' : dm + ' דקות נסיעה'}${dk > 0 ? ` ו-${dk} ק״מ` : ''}` : dm < 0 ? `: מוסיף ${dm === -1 ? 'דקת נסיעה' : -dm + ' דקות נסיעה'}` : ': אותו זמן נסיעה';
  const end = T.known ? `סיום משוער ${hm(T.finish)} במקום ${hm(base.finish)}.` : leftFrom(day) ? 'נקודת היציאה ידועה רק בטלפון, ולכן אי אפשר לחשב כמה זמן זה חוסך.' : 'יש כתובת שלא אותרה, ולכן אי אפשר לחשב כמה זמן זה חוסך.' + (best ? ' בסדר המוצע היא באה אחרי האחרות.' : '');
  const why = best && T.known && dm <= 0 ? ' הסדר הזה שומר על «ראשון», על «אחרון» ועל השעות שהובטחו ללקוחות.' : '';
  const pins = pinsLost(dayOrder(day)).map(x => ` הסימון «${PIN[x.pin]}» של ${esc(who(x))} יוסר.`).join('');
  return `<div class="prop"><b>${title}${eff}</b><p>${end}${why}${pins} הסדר לא משתנה עד שמאשרים.</p>
    <div><button type="button" class="btn pri sm" data-act="propok">החל שינויים</button><button type="button" class="btn sm" data-act="propno">בטל שינויים</button></div></div>`;
}
function stopsHtml(p, order, T, ended) {
  const st = placeOf(p.start);
  return `<div class="srow fix"><span class="sn ico">${ic(st.ic, 15)}</span><div class="sm"><b>${esc(st.name)}</b><small>יציאה</small></div><div class="se"><b>${hm(T.dep)}</b></div></div>`
    + order.map((id, i) => {
      const x = byId(id), l = T.legs[i] ?? {}; // a stop that was just added has no hours yet
      return i < ended ? doneRow(x, i) : `<div class="srow${U.hov === id ? ' hov' : ''}" data-act="stop" data-id="${esc(id)}" draggable="true" tabindex="0" role="button">
        <span class="sn">${i + 1}</span><div class="sm"><b>${esc(who(x))}</b><small>${x.pin ? PIN[x.pin] + ' · ' : ''}${esc(x.addr)}</small></div>
        <div class="se"><b>${hourT(l.arr)}</b><small${TRAVEL.placed(x) ? '>' + driveT(l) : ` class="un">${LOST}`}</small></div>${ic('grip', 16, 'grip')}</div>`;
    }).join('')
    + T.ends.map((e, i) => `<div class="srow fix"${i ? '' : ' data-drop="end"'}><span class="sn ico">${ic(PLACE[e.key].ic, 15)}</span><div class="sm"><b>${esc(PLACE[e.key].name)}</b><small>${e.key === 'home' ? 'סוף היום' : S.settings.home ? 'עצירה אחרונה לפני הבית' : 'סוף היום'}</small></div>
      <div class="se"><b>${hourT(e.arr)}</b><small${TRAVEL.placed(PLACE[e.key]) ? '>' + driveT(e) : ` class="un">${LOST}`}</small></div></div>`).join('');
}

/* ---- one stop ---- */
const backHtml = day => `<div class="meta"><button type="button" class="lnk" data-act="stopback">${ic('chevR', 14)}כל העצירות של ${dshort(day)}</button></div>`;
const editLink = x => `<button type="button" class="lnk" data-act="editstop" data-id="${esc(x.id)}">ערוך פרטים</button>`;
const moveHtml = '<button type="button" class="btn" data-act="moveday">העבר ליום אחר</button><button type="button" class="btn dng" data-act="delstop">הסר עצירה</button>';

function stopPlanHtml(x) {
  const day = x.day, p = planOf(day), order = dayOrder(day), i = order.indexOf(x.id), ended = order.filter(id => byId(id).done).length, found = TRAVEL.placed(x);
  const T = propOf(day) ? compareOrders(day, planOrder(day), order)[1] : timesFor(day, order), l = T.legs[i];
  const why = !found ? 'הכתובת לא אותרה במפה, אז שעת ההגעה לא ידועה. אחרי שמתקנים אותה, ההודעה מופיעה כאן.' : 'נקודה שלפני העצירה הזו לא אותרה במפה, אז שעת ההגעה לא ידועה, ואין עדיין הודעה.';
  return `<div class="dp-h">${backHtml(day)}
      <div class="ttl"><span class="sn">${i + 1}</span><h1>${esc(who(x))}</h1></div><div class="sub">${esc(x.addr)} · <button type="button" class="lnk" data-act="editaddr">שינוי כתובת</button>${x.kind === 'transfer' && found || !MAP.picks || !ACT.placestop ? '' : ` · <button type="button" class="lnk" data-act="placestop">${found ? 'הזז את הנעץ' : 'מקם על המפה'}</button>`}</div>
      <div class="chips" style="flex-wrap:wrap">${found ? '' : `<span class="chip r">${LOST}</span>${x.addr && day >= TODAY && LOCATE.on() ? '<button type="button" class="lnk" data-act="findstop">חפש במפה</button>' : ''}`}${certChip(x) || '<span class="chip">בלי תעודה</span>'}${coChips(x)}${x.pin ? `<span class="chip">${PIN[x.pin]}</span>` : ''}${certLink(x)}</div></div>
    <div class="dp-b" id="dp-b">
      <div class="dsec"><h3>זמנים</h3><dl class="kv"><dt>הגעה משוערת</dt><dd>${hourT(l.arr)}</dd>${x.told == null ? '' : `<dt>הובטח ללקוח</dt><dd>${hm(x.told)} עד ${hm(x.told + 120)}</dd>`}<dt>נסיעה לפניה</dt><dd>${l.drive == null ? '—' : l.drive + ' דק׳'}</dd>
        <dt><label for="s-min">זמן בעצירה</label></dt><dd><input class="inp" type="number" id="s-min" min="5" max="180" step="5" value="${x.stopMin || p.stopMin}"> דק׳</dd>
        <dt><label for="s-pos">מקום בסדר</label></dt><dd><select class="inp" id="s-pos">${order.map((_, j) => j < ended ? '' : `<option value="${j + 1}"${j === i ? ' selected' : ''}>${j + 1}</option>`).join('')}</select> מתוך ${order.length}</dd></dl></div>
      <div class="dsec"><h3>פרטים${editLink(x)}</h3><dl class="kv">${x.phone ? `<dt>טלפון</dt><dd>${phoneH(x.phone)}</dd>` : ''}
        <dt>דמי הובלה צפויים</dt><dd>${x.priv ? nis(x.priv) + ' מהלקוח' : 'לא צוינו'}</dd>${cosOf(x).length ? `<dt>לחברה</dt><dd>${coLines(x)}</dd>` : ''}</dl></div>
      <div class="dsec"><h3><label for="s-note">הערה</label></h3><textarea class="inp" id="s-note" rows="2" placeholder="הערה לעצירה" dir="auto">${esc(noteOf(x))}</textarea></div>
      ${x.kind !== 'transfer' && p.state !== 'live' ? `<div class="dsec"><h3>הודעת הערב</h3>${l.arr == null ? `<p class="hint">${why}</p>` : `<div class="msg">${esc(eveningText(x, l.arr))}</div>
        <p class="hint" style="margin-top:6px">כאן רואים רק את הנוסח. את ההודעה שולח המוביל בעצמו, מה-WhatsApp שבטלפון.</p>`}</div>` : ''}
    </div>
    <div class="dp-f">${moveHtml}</div>`;
}

function stopPastHtml(x) {
  const debt = S.debts.find(d => d.stop === x.id), some = x.got > 0 && !x.paid;
  const st = !x.done ? '<span class="chip r">לא נרשמה מסירה</span>' : x.fail ? '<span class="chip r">נכשלה</span>' : !x.priv ? '' : x.paid ? '<span class="chip g">שולם</span>' : `<span class="chip r"><span class="due">${some ? 'שולם חלק' : 'לא שולם'}</span></span>`;
  const paid = x.paid ? 'שולם' : some ? `התקבלו ${nis(x.got)}${debt ? ', נשארו ' + nis(debt.amt) : ''}` : 'לא שולם', owes = x.done && x.priv > 0 && !x.paid;
  return `<div class="dp-h">${backHtml(x.day)}
      <div class="ttl"><h1>${esc(who(x))}</h1></div><div class="sub">${esc(x.addr)}</div>
      <div class="chips" style="flex-wrap:wrap">${certChip(x)}${coChips(x)}${st}${certLink(x)}</div></div>
    <div class="dp-b" id="dp-b">
      <div class="dsec"><h3>מסירה${planOf(x.day).state === 'closed' ? '' : editLink(x)}</h3><dl class="kv">${x.done ? `<dt>${x.fail ? 'נרשמה בשעה' : 'נמסרה בשעה'}</dt><dd>${x.t ? hm(x.t) : 'לא ידועה'}</dd>` : '<dt>מצב</dt><dd>לא נרשמה מסירה</dd>'}${x.fail ? `<dt>למה נכשלה</dt><dd>${esc(LOCK.veil(x.note) || 'לא נרשמה סיבה')}</dd>` : ''}
        ${x.phone ? `<dt>טלפון</dt><dd>${phoneH(x.phone)}</dd>` : ''}</dl></div>
      ${x.fail && !x.priv && !x.coAmt ? '' : `<div class="dsec"><h3>כסף</h3><dl class="kv"><dt>מהלקוח</dt><dd${owes ? ' class="due"' : ''}>${!x.priv ? 'בלי סכום' : !x.done ? nis(x.priv) : `${nis(x.priv)}${x.method ? ' · ' + esc(x.method) : ''} · ${paid}`}</dd>
        ${cosOf(x).length ? `<dt>לחברה</dt><dd>${coLines(x)}</dd>` : ''}
        ${x.req ? `<dt>חשבונית</dt><dd><span class="asked">${MARK.asked}</span> ${x.no ? 'מס׳ ' + esc(x.no) + ' · ' : ''}${x.sent ? 'נשלחה' : 'עוד לא נשלחה'}</dd>` : ''}</dl></div>`}
      ${!x.fail && x.note ? `<div class="dsec"><h3>הערה</h3><p>${esc(LOCK.veil(x.note))}</p></div>` : ''}
    </div>
    <div class="dp-f">${x.done ? `<button type="button" class="btn" data-act="xlrow">${ic('table', 16)}תיקון בטבלאות</button>` : moveHtml}</div>`;
}

function drawMap() {
  const el = $('map');
  if (!el) return;
  const day = U.day, ds = dayStops(day), plan = isPlan(day);
  const stops = (plan ? dayOrder(day) : pastOrder(day)).map(byId).map((x, i) => ({ id: x.id, lon: x.lon, lat: x.lat, n: i + 1, name: who(x), state: x.fail ? 'fail' : x.done ? 'done' : 'plan' }));
  const st = placeOf(planOf(day).start), ends = ds.length || !plan ? endsOf(day).map(k => PLACE[k]) : [];
  MAP.draw(el, plan ? { stops, ends: [st, ...ends.filter(e => e !== st)], line: ds.length ? [st, ...stops, ...ends] : [], sel: U.stop, preview: !!propOf(day) }
    : { stops, ends: [], line: stops, sel: U.stop, past: true }, {
    onPick: id => { U.stop = id; paintDay(); },
    onHover: id => { for (const r of document.querySelectorAll('.srow[data-id]')) r.classList.toggle('hov', r.dataset.id === id); },
    onKind: paintNote,
  });
  paintNote();
}
/* Google's name stands in the corner of its map, and the buttons may not cover it */
function paintNote() {
  const n = document.querySelector('.dmap .mnote'), c = document.querySelector('.dmap .mctl');
  if (n) n.textContent = MAP.note();
  if (c) c.style.bottom = MAP.kind() === 'google' ? '30px' : '';
}

/* ---- the note of a stop is saved when the mover leaves the field ---- */
let draft = null, sending = null;
const noteOf = x => LOCK.veil([draft, sending].find(d => d?.id === x.id)?.text ?? x.note);
/* The sums were locked: a note with a sum that is being typed is saved, and shows as every note does then. */
function noteLocked() {
  if (!draft || !LOCK.said(draft.text)) return;
  typing.delete($('s-note'));
  saveNote();
}
/* The sums were opened, and a note waited for them: it is saved with the sums that the dots stood for. */
function noteOpened() {
  if (draft?.held !== 'no') return;
  const real = byId(draft.id)?.note, text = LOCK.unveil(draft.text, draft.was, real);
  typing.delete($('s-note'));
  /* a dot of it was deleted: the engine says that it was not saved, and the text stays */
  if (text !== null) draft = { ...draft, text, was: real };
  saveNote();
}
/* The note is being typed in now, and is saved when it is left. */
const noteOpen = () => draft?.id === U.stop && document.activeElement?.id === 's-note';
async function saveNote() {
  const d = draft, x = d && byId(d.id), first = sending?.id === d?.id ? sending : null;
  draft = null;
  if (!x || !first && x.note === d.text) return;
  sending = d;
  /* A note that was corrected while it is being saved is written over the first one, and not beside it. */
  d.done = (async () => {
    if (first && !(await first.done).ok) d.was = first.was;
    return byId(d.id)?.note === d.text ? { ok: true } : act('setStop', { id: d.id, note: d.text, was: { note: d.was } });
  })();
  const r = await d.done, now = byId(d.id), last = sending === d;
  if (last) sending = null;
  if (r.ok || !last) return;
  if (draft?.id === d.id && draft.was === d.text) draft.was = d.was;
  /* What was typed stays, and is sent again when it is left again or when the connection is back. Never by every repaint:
     a server that refuses would be asked without an end. A stop that is over has no field to keep it in. */
  if (now && !now.done && isPlan(now.day)) draft ??= { ...d, held: S.offline ? 'line' : 'no' };
  paintState();
  soon();
}
addEventListener('hashchange', saveNote);
addEventListener('pagehide', saveNote);

let dragId = null;
function bindDay() {
  const pn = $('dpanel'), day = U.day;
  if (!pn) return;
  if (U.props[day] && dayStops(day).length && !propOf(day)) delete U.props[day];   /* the phone wrote the same order, or closed the day */
  const on = (id, ev, fn) => { const el = $(id); if (el) el['on' + ev] = e => fn(e.target.value); };
  /* Out of the range nothing is saved, and it is said: a number that changes by itself is not what the mover typed. */
  const mins = v => { const m = +v; if (Number.isInteger(m) && m >= 5 && m <= 180) return m; soon(); say('זמן בעצירה הוא מספר שלם, בין 5 ל-180 דקות. הזמן לא השתנה.'); return 0; };
  const send = async (name, args) => { if (!(await act(name, args)).ok) soon(); };
  /* with what the panel showed: another device may have chosen otherwise while it was typed here, and then it is said */
  const p = planOf(day), stay = byId(U.stop)?.stopMin ?? 0, shown = { dep: p.depSet ? p.dep : '', stopMin: p.stopMin, start: p.start, end: p.end };
  const plan = args => send('setPlan', { day, ...args, was: Object.fromEntries(Object.keys(args).map(k => [k, shown[k]])) });
  on('p-dep', 'change', v => {
    /* 24 hours, as the app shows them: 8, 830, 8:30 and 08.30 are all understood */
    const m = v.trim().match(/^(\d{1,2})[:.]?(\d{2})?$/), h = m ? +m[1] : 99, mi = m && m[2] ? +m[2] : 0, dep = pad(h) + ':' + pad(mi);
    soon();
    if (h > 23 || mi > 59) return say('שעה לא ברורה. כותבים שעה ודקות, למשל 08:30.');
    if (dep === planOf(day).dep) return;
    /* an hour that passed today is not saved (rule 21) */
    if (leavesToday(day) && h * 60 + mi < nowMin()) return ask(`השעה ${dep} כבר עברה`, 'אפשר לצאת עכשיו או לבחור שעה אחרת.', [
      ['צא עכשיו', '', () => plan({ dep: hm(nowMin()) })], ['שעה אחרת', '', () => $('p-dep')?.select()]]);
    plan({ dep });
  });
  on('p-stop', 'change', v => { const m = v.trim() ? mins(v) : soon(); if (m) plan({ stopMin: m }); });
  on('p-start', 'change', v => plan({ start: v }));
  on('p-end', 'change', v => plan({ end: v }));
  on('s-min', 'change', v => { const m = v.trim() ? mins(v) : 0; if (m || !v.trim()) send('setStop', { id: U.stop, stopMin: m, was: { stopMin: stay } }); });   /* empty: the day's time again */
  /* was: the note that the field showed when the typing began. What the phone writes after it is not lost. */
  on('s-note', 'input', v => {
    const note = sending?.id === U.stop ? sending.text : byId(U.stop)?.note;
    /* back to what it was: nothing to save, and the field follows the note again when the sums open or lock */
    draft = v === LOCK.veil(note ?? '') ? null : { id: U.stop, text: v, was: draft?.id === U.stop ? draft.was : note };
    if (!draft) typing.delete($('s-note'));
  });
  on('s-note', 'blur', saveNote);
  on('s-pos', 'change', v => {
    const id = U.stop, order = dayOrder(day).filter(i => i !== id);
    order.splice(+v - 1, 0, id);
    setPending(day, order); U.stop = null; paintDay();
  });
  pn.onmouseover = e => { const r = e.target.closest('.srow[data-id]'); MAP.hover(r ? r.dataset.id : null); };
  pn.onmouseleave = () => MAP.hover(null);
  /* dragging a row proposes a new order; nothing changes until «החל שינויים». Below the last row is the last place. */
  const target = e => {
    const r = e.target.closest?.('.srow'), rows = pn.querySelectorAll('.srow'), end = rows[rows.length - 1];
    return r ? (r.draggable || r.dataset.drop ? r : null) : e.target.id === 'dp-b' && e.clientY > end.getBoundingClientRect().bottom ? pn.querySelector('[data-drop]') ?? end : null;
  };
  const clear = () => { for (const o of pn.querySelectorAll('.drop,.dragging')) o.classList.remove('drop', 'dragging'); };
  pn.ondragstart = e => {
    const r = e.target.closest?.('.srow[draggable]');
    if (!r) return;
    dragId = r.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId);
    setTimeout(() => r.classList.add('dragging'));
  };
  pn.ondragover = e => {
    const r = dragId && target(e);
    if (!r) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    if (!r.classList.contains('drop')) { for (const o of pn.querySelectorAll('.drop')) o.classList.remove('drop'); r.classList.add('drop'); }
  };
  pn.ondrop = e => {
    const r = dragId && target(e);
    if (!r) return;
    e.preventDefault();
    const id = dragId, before = r.contains(e.target) ? r.dataset.id : null;
    dragId = null;
    if (before === id) return clear();
    const order = dayOrder(day).filter(i => i !== id);
    order.splice(before ? order.indexOf(before) : order.length, 0, id);
    setPending(day, order); paintDay();
  };
  pn.ondragend = () => { dragId = null; clear(); };
}

/* A repaint that comes from the data and not from a tap. It comes a moment later, when the field that was left has
   already handed the focus on, and not while a button is held or a row is dragged (main.js repaints after that). */
let later = 0;
function soon() {
  clearTimeout(later);
  later = setTimeout(() => {
    if (route() !== 'day' || phase !== 'ok') return;
    if (held || dragged) owed = true; else keep(paintDay, true);
  });
}
function paintDay() {
  const pn = $('dpanel');
  if (!pn) return render();
  if (U.stop && byId(U.stop)?.day !== U.day) U.stop = null;
  if (draft && (draft.held === 'line' ? !S.offline && !noteOpen() : !draft.held && draft.id !== U.stop)) saveNote();
  const b = $('dp-b'), top = b ? b.scrollTop : 0, was = pn.dataset.at, now = pn.dataset.at = [U.day, U.stop, U.dtab].join();
  if ($('s-note')) $('s-note').onblur = null;   /* a repaint takes the field away, and that is not leaving it */
  pn.innerHTML = panelHtml(U.day);
  if ($('dp-b') && was === now) $('dp-b').scrollTop = top;
  bindDay(); drawMap();
  /* a stop was added, removed or moved, an address or an hour changed, or a new order is proposed */
  if (isPlan(U.day) && wayKey(U.day) !== askedFor) loadTimes();
}
P.day = {
  html() {
    return `<div class="dayp"><section class="dpanel" id="dpanel" data-at="${esc([U.day, U.stop, U.dtab].join())}" aria-label="העצירות של היום">${panelHtml(U.day)}</section>
      <div class="dmap"><div id="map"></div>
        <div class="mctl"><button type="button" data-act="mzoom" data-v="1.4" aria-label="התקרב">${ic('plus', 17)}</button><button type="button" data-act="mzoom" data-v="0.714" aria-label="התרחק">${ic('minus', 17)}</button><button type="button" data-act="mzoom" data-v="0" aria-label="הצג את כל המסלול">${ic('fit', 17)}</button></div>
        <div class="mnote"></div></div></div>`;
  },
  mount() {
    bindDay(); drawMap();
    if (isPlan(U.day) && (shownDay !== U.day || wayKey(U.day) !== askedFor)) loadTimes();
    shownDay = U.day;
  },
  repaint: soon,
};
addEventListener('hashchange', () => { if (route() !== 'day') shownDay = 0; });   /* coming back is opening the day again */
ACT.mzoom = b => { const v = +b.dataset.v; v ? MAP.zoom(v) : MAP.fit(); };
ACT.dtab = b => { U.dtab = b.dataset.v; paintDay(); };
ACT.stop = b => { U.stop = b.dataset.id; paintDay(); };
ACT.stopback = () => { U.stop = null; paintDay(); };
ACT.retime = () => loadTimes({ fresh: true });
ACT.sort = () => {
  const day = U.day, best = bestOrder(day);
  const open = dayStops(day).filter(x => !x.done), lost = open.filter(x => !TRAVEL.placed(x)).length;
  if (open.length && lost === open.length) say('אף כתובת של היום לא אותרה על המפה, ולכן אי אפשר לסדר לפי מרחק. תקן את הכתובות, או גרור את העצירות לסדר שלך.');
  else if (!TRAVEL.placed(wayOf(day, planOrder(day)).points[0])) say(planOf(day).state === 'live' ? 'המסלול כבר יצא, והנקודה שהוא ממשיך ממנה ידועה רק בטלפון. אפשר לסדר אותו באפליקציה, או לגרור כאן את העצירות לסדר אחר.' : 'אין נקודת התחלה על המפה. בחר מחסן או בית כדי לסדר את המסלול.');
  else if (best.join() === planOrder(day).join()) { delete U.props[day]; say(dayStops(day).some(x => !x.done && (x.pin || x.told != null)) ? 'לא נמצא סדר טוב יותר ששומר על «ראשון», על «אחרון» ועל השעות שהובטחו ללקוחות.' : 'הסדר של עכשיו הוא הקצר ביותר. לא נמצא סדר שחוסך זמן.'); }
  else U.props[day] = { order: best, kind: 'best', by: sortedBy(day), was: planOrder(day) };
  U.dtab = 'stops'; U.stop = null; paintDay();
};
ACT.propok = async () => {
  const day = U.day, prop = propOf(day), order = dayOrder(day);
  if (!prop) return;
  delete U.props[day];
  const r = await act('setOrder', { day, order, was: prop.was, legs: minutesOf(day, order), legsNow: minutesOf(day, planOrder(day)) }, 'סדר העצירות עודכן');
  if (r.ok) return;
  /* changed: another device ordered the day meanwhile. The route of now is shown, and the order that was made from the old one goes. */
  if (!r.changed) U.props[day] ??= prop;
  soon();
};
ACT.propno = () => { delete U.props[U.day]; paintDay(); };
ACT.xlday = () => XL.open('cash', { m: monOf(U.day), day: U.day });
ACT.xlrow = () => {
  const x = byId(U.stop);
  if (!x) return;
  /* a delivery without a customer's sum has no row of its own in «לקוחות»; its day in «פירוט» holds it */
  const m = monOf(x.day), own = ENGINE.sheet ? ENGINE.sheet('cust', m).rows.some(r => r.cells.some(c => c?.stop === x.id)) : x.priv > 0;
  own ? XL.open('cust', { m, stop: x.id }) : XL.open('det', { m, day: x.day });
};
