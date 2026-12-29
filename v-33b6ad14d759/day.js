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
/* An order that is not another one is still approved when stops wait for a place: it gives them the one they have (order.js),
   or takes off a pin that waits. */
const sameAsNow = (day, order) => driven(order).join() === planOrder(day).join() && !(waitsOf(day).some(x => x.pin) && pinsLost(driven(order)).length);
const propOf = day => !isPlan(day) || sameAsNow(day, dayOrder(day)) && !(waitsOf(day).length && ORDERS[U.props[day]?.kind]) ? null : U.props[day];
/* was: the order of the day that the mover saw when the proposal began. The engine compares it with the order of now (rule 46). */
function setPending(day, order) { if (sameAsNow(day, order)) delete U.props[day]; else U.props[day] = { order, kind: 'manual', was: propOf(day)?.was ?? planOrder(day) }; }
/* every day keeps its own order until it is approved or given up */
const propDays = () => Object.keys(U.props).map(Number).filter(propOf);
/* A day that passed and did not leave has no order to approve. It is said, on every screen: the mover was told that it waits. */
function dropPassed() {
  const gone = Object.keys(U.props).map(Number).filter(d => planOf(d).state === 'open');
  for (const d of gone) { delete U.props[d]; say(`${dshort(d)} עבר בלי שהמסלול התחיל, והסדר החדש לא הוחל. הסדר הקודם נשאר.`); }
}
/* What «סדר מסלול» sorted by. When any of it changed since, the order still waits, and is not called the proposed one any more. */
const sortedBy = day => { const p = planOf(day); return [p.dep, p.stopMin, p.start, PLACE[p.start]?.lat, PLACE[p.start]?.lon, p.end, p.rest?.after, p.rest?.minutes, S.settings.home, ...dayStops(day).map(x => [x.id, x.lat, x.lon, x.stopMin, x.driveMin, x.pin, x.told, x.done].join()).sort()].join('|'); };

/* «ראשון» and «אחרון» that a new order does not keep: approving it takes them off, by the app's rule. */
function pinsLost(order) {
  const open = order.map(byId).filter(x => !x.done), end = [...open].reverse();
  const off = (list, pin) => list.filter((x, i) => x.pin === pin && list.slice(0, i).some(o => o.pin !== pin));
  return [...off(open, 'first'), ...off(end, 'last')];
}

/* ---- drive times: Google is asked only by a press on «חשב זמנים» or «חשב שוב», about the order that is shown ---- */
let asking = null, focusBack = false;   /* asking: {day, key}, the route that is being asked about */
async function calcTimes() {
  const day = U.day, by = person;
  if (asking?.day === day) return;
  const me = asking = { day, key: '', focus: document.activeElement?.dataset.act === 'retime' };
  /* nobody pays for a route that nobody looks at: another day or screen, or leaving the site, ends the questions */
  const looks = () => phase === 'ok' && !leaving && person === by && route() === 'day' && U.day === day;
  soon();
  /* what was typed a moment before the press is still being saved, and the hours are those that come of it */
  for (let i = 0; i < 100 && S.busy; i++) await new Promise(ok => { setTimeout(ok, 100); });
  if (asking !== me) return;
  if (!looks() || !isPlan(day)) { asking = null; return; }
  const order = dayOrder(day), w = wayOf(day, order), was = hoursAre(day, order), all = /exact|old/.test(was.is) && timesFor(day, order).sure;
  me.key = wayKey(day, order);
  const got = await TRAVEL.load(w.points, w.at, w.stopMin, { fresh: was.is === 'exact', all, older: freshFor(day), still: () => looks() && wayKey(day, dayOrder(day)) === me.key });
  if (asking === me) asking = null;
  if (!got) return void soon();   /* something newer took over, or the day was left */
  /* the hours of the last calculation stay as they were when the new ones did not all come */
  if (all && !got.whole) say(`${TRAVEL.shut() ? 'אין חיבור ל-Google. רענן את הדף כדי לחשב שוב.' : 'Google לא החזיר את כל הזמנים החדשים.'} השעות נשארו לפי החישוב של ${whenT(was.at)}.`);
  else TRAVEL.note(day, me.key, got);
  focusBack = me.focus && U.day === day;
  repaint();
}
/* The route was changed while it was asked about: the rest of the questions would be about a route that is not there. */
function dropAsking() { if (asking?.key && asking.day === U.day && asking.key !== wayKey(U.day, dayOrder(U.day))) { asking = null; TRAVEL.stop(); } }
const askingNow = () => asking?.day === U.day;

/* Hours change by the clock alone: they turn old, and on a day that counts from now they move with it. What was drawn is
   compared every minute, when the mover comes back to the page and when a field is left; never while something is typed. */
let drawnAs = null;
const hoursSig = T => JSON.stringify([T.are.is, T.dep, U.stop ? T.late : 0, T.finish, ...[...T.legs, ...T.ends].map(l => [l.arr, l.drive, l.rough, l.moved])]);
const drewHours = (day, T) => { drawnAs = { r: route(), day, sig: hoursSig(T) }; };
const isField = f => !!f?.matches?.('input,textarea,select') && $('view').contains(f);
function hoursTick() {
  const d = drawnAs;
  if (phase !== 'ok' || document.hidden || !d || d.r !== route() || isField(document.activeElement)) return;
  if (hoursSig(timesFor(d.day, d.r === 'day' ? dayOrder(d.day) : planOrder(d.day))) !== d.sig) repaint();
}
setInterval(hoursTick, 60000);
document.addEventListener('visibilitychange', hoursTick);
document.addEventListener('focusout', e => { if (isField(e.target)) setTimeout(hoursTick); });
/* Google closed the map of this page, and the strip says what can be done about it */
GOOGLE.onFail(() => soon());

/* told: the strip already says that they are an estimate */
const updatedHtml = (are, told) => askingNow() ? 'מחשב זמנים…' : /none|typed/.test(are.is) ? ''
  : are.is === 'exact' ? `חושבו ב-${whenT(are.at)}<span class="np"> · <button type="button" class="lnk" data-act="retime">חשב שוב</button></span>` : told ? '' : '<span class="est">שעות משוערות</span>';
/* where the calculation starts from, as the mover would say it. The last one: the first row of the list says it too */
function fromT(day) {
  const p = planOf(day), dep = hm(leaveAt(day)), last = driven(p.order).map(byId).filter(x => x.done).at(-1), at = p.start === 'home' ? 'הבית' : placeOf(p.start).name;
  const from = (/^[א-ת]/.test(at) ? 'מ' : 'מ-') + at;
  if (last) return ['', `מהעצירה האחרונה שהסתיימה, ב-${hm(last.t)}`, false];
  return leaveAt(day) !== toMin(p.dep || S.newDay.dep) ? [`השעה ${p.dep} כבר עברה. `, `לפי יציאה עכשיו ${from}`, false] : ['', `לפי יציאה ב-${dep} ${from}`, true];
}
/* The strip that says why the hours are not exact, with the button. small: beside the times of one stop. */
function stripHtml(day, are, small) {
  const { is, at } = are, busy = askingNow(), shut = is !== 'guess' && !busy && TRAVEL.shut();
  if (/none|typed|exact/.test(is) || is === 'guess' && (day < TODAY && planOf(day).state !== 'live')) return '';
  const [passed, from, seen] = is === 'guess' ? [] : fromT(day), far = 'לפי מרחק בלבד, בלי פקקים.', will = `${passed}החישוב יהיה ${from}.`;
  const [title, says] = busy ? ['מחשב זמנים…', esc(from) + '.'] : {
    guess: ['השעות משוערות', GOOGLE.without() ? far + ` זמנים לפי הפקקים רואים ${inApp()}.` : far], never: ['השעות משוערות', seen ? far : `${far} <span class="np">${esc(will)}</span>`],
    changed: ['המסלול השתנה, והשעות לא מעודכנות', `<span class="np">${esc(will)}</span>`],
    order: ['הסדר הזה עוד לא חושב, והשעות משוערות', `<span class="np">${esc(will)}</span>`],
    old: [`הזמנים חושבו ב-${at && whenT(at)}, והפקקים אולי השתנו`, ''],
    part: ['Google לא החזיר את כל הזמנים', 'ייתכן שהמכסה היומית נגמרה או שאין חיבור. השעות עם ≈ נשארו משוערות.'] }[is];
  /* pressing again cannot help here, and it is not the quota */
  const text = shut ? `${is === 'never' ? far + ' ' : is === 'part' ? 'השעות עם ≈ משוערות. ' : ''}<span class="np">אין חיבור ל-Google. רענן את הדף, ואז חשב זמנים.</span>` : says;
  const button = shut ? '<button type="button" class="btn sm" data-act="newer">רענן את הדף</button>'
    : `<button type="button" class="btn sm" data-act="retime"${busy ? ' disabled' : ''}>${is === 'old' ? 'חשב שוב' : is === 'part' ? 'נסה שוב' : 'חשב זמנים'}</button>`;
  /* the usual day has one short line beside the button */
  const one = is === 'never' && seen && !shut && !busy;
  return `<div class="rt${small ? ' sm' : one ? ' one' : ''}"><div><b>${title}</b>${is === 'guess' ? '' : button}</div>${text && !small ? `<p${shut ? ' class="how"' : ''}>${text}</p>` : ''}</div>`;
}

/* ---- a customer who was told an hour, and the route now comes at another one (rule 19). Whom it touches is the engine's to say.
   By an estimate it may only have moved, and the words say so ---- */
const toldT = m => m.to == null ? hm(m.from) : `בין ${hm(m.from)} ל-${hm(m.to)}`;
const movedChip = l => l.moved ? `<span class="chip${l.rough ? '' : ' a'}">${l.rough ? 'אולי השעה השתנתה' : 'השעה השתנתה'}</span>` : '';
/* one: the stop that is open. Its own hour is in its times, and here are the others. */
function movedHtml(day, T, one) {
  const all = T.legs.filter(l => l.moved && l.id !== one), n = all.length, rough = all.some(l => l.rough);
  if (!n) return '';
  const more = one ? 'עוד ' : '', to = n === 1 ? `אצל ${more}לקוח אחד שכבר נאמרה לו שעה` : `אצל ${more}${n} לקוחות שכבר נאמרה להם שעה`;
  const what = propOf(day) ? `בסדר החדש השעה ${rough ? 'אולי ' : ''}שונה ` : rough ? 'אולי השעה השתנתה ' : 'השעה השתנתה ';
  /* above the list the box of the hours says that they are an estimate, and has the button. On a stop that box has no text. */
  const tail = !rough ? 'הודעה מעודכנת פותחים מתוך העצירה.' : !one ? '' : `זו הערכה לפי מרחק בלבד.${asksGoogle(day) ? ' חשב זמנים כדי לדעת.' : ''}`;
  return `<div class="wait mvd" role="status">${ic('info', 16)}<span><b>${what}${to}.</b>${tail && ' ' + tail}</span></div>`;
}

/* ---- words ---- */
const LOST = GOOGLE.without() ? 'אין מיקום על המפה' : 'הכתובת לא אותרה';
const LATER = () => `המיקום נמצא לבד כשפותחים את היום הזה ${inApp()}.`;   /* on a site that was built without Google's map */
/* a stop without a place that the site still looks for, or had no answer about, is not one that is not on the map */
const lostT = x => ({ ask: 'מחפש במפה…', fail: 'החיפוש במפה לא הצליח' })[LOCATE.state(x)] ?? LOST;
const PIN = { first: 'ראשון', last: 'אחרון' };   /* where the mover put the stop, here or in the app; a sort keeps it there */
const PINS = { first: 'ראשון', '': 'אוטו', last: 'אחרון' };
const cosOf = x => KEYS.filter(k => k in (x.cos || {}) || k === x.co);
const coChips = x => cosOf(x).map(k => `<span class="chip">${CO[k]}</span>`).join('');
const coLines = x => cosOf(x).map(k => `<div>${x.cos?.[k] ? nis(x.cos[k]) + ' · ' : ''}${CO[k]}</div>`).join('');
const certChip = x => x.cert ? `<span class="chip"><span class="k-${x.kind}">${KIND[x.kind]} ${esc(x.cert)}</span></span>` : '';
const certLink = x => x.certId ? `<button type="button" class="lnk" data-act="viewcert" data-id="${esc(x.id)}">צפייה בתעודה</button>` : '';
const driveT = l => l.drive == null ? '' : about(l.drive, l.roughDrive) + ' דק׳ נסיעה' + (l.typed ? ' · ידני' : '');
const placeOf = key => PLACE[key] ?? { name: 'לא נבחרה נקודה', ic: 'house', lat: null, lon: null };

function navHtml(day, chip) {
  const all = withStops(), prev = all.filter(d => d < day).pop(), next = all.find(d => d > day);
  return `<div class="meta"><button type="button" class="ib" data-act="day" data-day="${prev ?? ''}" aria-label="היום הקודם שיש בו עצירות" ${prev ? '' : 'disabled'}>${ic('chevR')}</button>
    <span>${(PHONE.matches ? dmid : dlong)(day)}</span><button type="button" class="ib" data-act="day" data-day="${next ?? ''}" aria-label="היום הבא שיש בו עצירות" ${next ? '' : 'disabled'}>${ic('chevL')}</button>
    <span class="grow"></span>${chip}${RESET.button(day)}</div>`;
}
const papersHtml = n => n ? `<div class="wait">${ic('info', 16)}<b>${many(n, 'תעודה אחת מחכה', 'תעודות מחכות')} לאישור</b><button type="button" class="lnk" data-act="approve">לאישור</button></div>` : '';

function panelHtml(day) {
  if (AREAS.on(day)) return AREAS.html(day);
  refit(day);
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
    <span class="sn${x.fail ? ' fail' : x.done ? ' done' : ''}">${i + 1}</span><div class="sm"><b title="${esc(who(x))}">${esc(who(x))}</b><small title="${esc(x.addr)}">${esc(x.addr)}</small></div>
    <div class="se"><b>${x.done && x.t ? hm(x.t) : '—'}</b><small${bad ? ` class="${bad === 'due' ? bad : 'un'}"` : ''}>${text}</small></div></div>`;
}
const addB = `<button type="button" class="btn" data-act="addstop">${ic('plus', 16)}הוסף עצירה</button>`;
/* the overview says it in these words too (home.js) */
const unclosedHtml = ds => `<div class="sub">היום הזה עוד לא נסגר. ${ds.every(x => x.done) ? 'אפשר לסגור אותו.' : 'פותחים עצירה ורושמים מה היה בה.'}</div>`;
const pastOrder = day => { const p = planOf(day).order; return driven([...p, ...dayStops(day).map(x => x.id).filter(id => !p.includes(id))]); };
const pastRest = (r, id) => r?.after !== id ? '' : `<div class="srow fix"><span class="sn ico">${ic('coffee', 15)}</span><div class="sm"><b>${esc(r.title)}</b><small>${r.until == null ? '' : 'עד ' + hm(r.until)}</small></div><div class="se"><b>${r.from == null ? '—' : hm(r.from)}</b></div></div>`;
function pastHtml(day, ds) {
  const { state } = planOf(day), open = state === 'open', typed = moneyDay(day);
  const acts = DELIVERY.closeButton(day) + (ds.length || typed ? `<button type="button" class="btn" data-act="xlday">${ic('table', 16)}הצג ב«תזרים»</button>` : '') + (state === 'closed' ? '' : addB);
  return `<div class="dp-h">${navHtml(day, !ds.length ? '' : open ? '<span class="chip a">עוד לא נסגר</span>' : '<span class="chip">סגור</span>')}<div class="ttl"><h1>${ds.length ? stopsT(ds.length) : 'אין אספקות ביום הזה'}</h1></div>
      <div class="sub">${ds.length || typed ? `התקבלו ${nis(total('recv', day))} מלקוחות · ${nis(coDay(day))} לפנטהאוז${typed ? '. הסכום נכתב בטבלאות, בלי אספקה.' : ''}` : 'היום עבר, ולא נרשמו בו עצירות.' + (state === 'closed' ? '' : ' אפשר עדיין להוסיף.')}</div>${typed ? '' : waysLine(day)}
      ${ds.length && open ? unclosedHtml(ds) : ''}<div class="gap"></div></div>
    <div class="dp-b" id="dp-b">${papersHtml(planOf(day).wait)}${UPLOAD.zone(day, ds.length ? 'row' : 'big')}${pastOrder(day).map((id, i) => doneRow(byId(id), i) + pastRest(planOf(day).rest, id)).join('')}${OFFROUTE.html(day)}</div>
    ${acts && `<div class="dp-f">${acts}</div>`}`;
}

/* ---- a day that is planned, or a route that is under way ---- */
function planHtml(day, ds) {
  const p = planOf(day), prop = propOf(day), order = dayOrder(day), live = p.state === 'live', ended = ds.filter(x => x.done).length;
  const T = timesFor(day, order), strip = stripHtml(day, T.are);
  const waits = prop ? propHtml(day, prop, compareOrders(day, planOrder(day), order)) : waitHtml(day);
  drewHours(day, T);
  let sub = 'עוד לא תוכנן';
  if (ds.length) sub = `${live ? `${ended} מתוך ${ds.length} הסתיימו` : `יציאה ${hm(T.dep)}`} · ${ended === ds.length ? 'כל העצירות נרשמו' : finishT(T)}${T.whole ? ` · ${T.kms} ק״מ` : ''}`;
  return `<div class="dp-h">${navHtml(day, !ds.length ? '' : `<span class="chip b">${live ? 'המסלול התחיל' : 'מתוכנן'}</span>`)}<div class="ttl"><h1>${ds.length ? stopsT(ds.length) : p.wait || UPLOAD.coming(day) ? 'עוד אין עצירות' : 'יום ריק'}</h1></div>
      <div class="sub">${sub}</div>${ds.length && ended === ds.length ? unclosedHtml(ds) : ''}
      <div class="dp-t">${tabsH('dtab', U.dtab === 'times' ? 'times' : 'stops', [['stops', 'עצירות'], ['times', 'יציאה וזמנים']])}${ds.length ? `<span id="d-upd">${updatedHtml(T.are, !!strip)}</span>` : ''}</div></div>
    <div class="dp-b" id="dp-b">${U.dtab === 'times' ? strip + waits + movedHtml(day, T) + timesHtml(day, p, live) : papersHtml(p.wait) + (ds.length ? UPLOAD.zone(day, 'row') : '') + strip + waits + movedHtml(day, T) + (ds.length ? stopsHtml(p, order, T, ended)
      : UPLOAD.zone(day, p.wait ? 'row' : 'big')) + OFFROUTE.html(day)}</div>
    <div class="dp-f">${PHONE.matches && prop && U.dtab !== 'times' ? `<div class="dp-ok">${OKNO}</div>` : ''}${DELIVERY.closeButton(day) || `<button type="button" class="btn${!ds.length || waits ? '' : ' pri'}" data-act="sort" ${ds.length - ended < 2 ? 'disabled' : ''}>${ic('route', 16)}סדר מסלול</button><button type="button" class="btn" data-act="reverse" ${ds.length - ended < 2 ? 'disabled' : ''}>${ic('swap', 16)}הפוך מסלול</button>`}${addB}</div>`;
}
function timesHtml(day, p, live) {
  const opt = (v, label, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`, home = !!S.settings.home, off = live ? ' disabled' : '';
  const ends = [['home', home ? PLACE.home.name : 'העצירה האחרונה'], ...['udim', 'rishpon'].map(k => [k, PLACE[k].name + (home ? ', ואז הביתה' : '')])];
  return `<div class="form">
    <label for="p-dep">שעת יציאה<input class="inp" type="text" id="p-dep" inputmode="numeric" maxlength="5" autocomplete="off" dir="ltr" style="text-align:right" value="${esc(p.dep)}"${off}>${leaveAt(day) !== toMin(p.dep) ? `<span class="hint">השעה ${esc(p.dep)} כבר עברה, ולכן הזמנים נספרים מעכשיו.</span>` : ''}</label>
    <label for="p-stop">זמן בכל עצירה, בדקות<input class="inp" type="number" id="p-stop" min="0" max="180" step="5" value="${p.stopMin}"><span class="hint">לעצירה מסוימת אפשר לקבוע זמן אחר, בתוך העצירה.</span></label>
    <label for="p-start">נקודת התחלה<select class="inp" id="p-start"${off}>${PLACE[p.start] ? '' : '<option value="" selected disabled>לא נבחרה נקודה</option>'}${[...new Set(['udim', 'rishpon', ...(home ? ['home'] : []), ...(PLACE[p.start] ? [p.start] : [])])].map(k => opt(k, PLACE[k].name, p.start)).join('')}${opt(TIMES.OTHER, 'כתובת אחרת…', '')}</select>${TIMES.startHint(p)}</label>
    <label for="p-end">נקודת סיום<select class="inp" id="p-end">${ends.map(([k, label]) => opt(k, label, p.end || 'home')).join('')}</select></label>
    <p class="hint">${live ? 'המסלול כבר התחיל, ולכן שעת היציאה ונקודת ההתחלה לא משתנות.'
      : `${GOOGLE.hasKey() ? 'הזמנים מ-Google, לפי הפקקים בשעת היציאה, מתעדכנים רק בלחיצה על «חשב זמנים». ' : ''}ביום עצמו, «התחל» ${inApp()} יוצא תמיד מהמיקום ומהשעה האמיתיים.`}</p>${dayStops(day).length ? `<p>${TIMES.howB()}</p>` : ''}</div>`;
}
/* Every place of the way ahead is known, and only the one that the route left from is not. */
const leftFrom = day => { const [from, ...way] = wayOf(day, planOrder(day)).points; return planOf(day).state === 'live' && !TRAVEL.placed(from) && way.every(TRAVEL.placed); };
/* on a phone these two are at the bottom of the screen, and not in the list */
const OKNO = '<button type="button" class="btn pri" data-act="propok">החל שינויים</button><button type="button" class="btn" data-act="propno">בטל שינויים</button>';
function propHtml(day, prop, { base, T, real, rough }) {
  const asSorted = prop.by === sortedBy(day), best = prop.kind === 'best' && asSorted, same = dayOrder(day).join() === planOrder(day).join(), late = prop.shown = breaksOf(day);
  const title = asSorted || prop.kind === 'reverse' ? ORDERS[prop.kind] : 'סדר חדש', dm = base.mins - T.mins, dk = base.way && T.way ? base.kms - T.kms : 0;
  /* by the estimate the two finish hours are left out: the one above the list may be Google's, and there would be two */
  const some = rough ? 'בערך ' : '', n = Math.abs(dm), mins = some + (n === 1 ? 'דקת נסיעה' : n + ' דקות נסיעה');
  const eff = !T.known ? '' : dm > 0 ? `: חוסך ${mins}${dk > 0 ? ` ו-${dk} ק״מ` : ''}` : dm < 0 ? `: מוסיף ${mins}` : `: ${some}אותו זמן נסיעה`;
  /* «עדכן מסלול» only places what waits: it was never said to save anything */
  const unsaid = prop.kind === 'update' ? ', ולכן שעת הסיום לא ידועה.' : ', ולכן אי אפשר לחשב כמה זמן זה חוסך.';
  const end = T.known ? real ? `סיום משוער ${hourT(T.finish, T.rough)} במקום ${hourT(base.finish, base.rough)}.` : 'לפי מרחק בלבד, בלי פקקים.' : leftFrom(day) ? `נקודת היציאה ידועה רק ${inApp()}` + unsaid : (GOOGLE.without() ? 'יש עצירה בלי מיקום על המפה' : 'יש כתובת שלא אותרה') + unsaid + (best ? ' בסדר המוצע היא באה אחרי האחרות.' : '');
  const why = best && T.known && dm <= 0 && !same && !late.length ? ' הסדר הזה שומר על «ראשון», על «אחרון» ועל השעות שהובטחו ללקוחות.' : '';
  const pins = pinsLost(dayOrder(day)).map(x => ` הסימון «${PIN[x.pin]}» של ${esc(who(x))} יוסר.`).join('');
  return `<div class="prop"><b>${title}${same ? ': סדר העצירות לא משתנה' : eff}</b><p>${same ? '' : end}${why}${pins}${same ? '' : ' הסדר ישתנה רק אחרי «החל שינויים».'}</p>${lateHtml(late)}${lostHtml(day, prop)}
    <div>${PHONE.matches && U.dtab !== 'times' ? '' : OKNO.replaceAll('class="btn', 'class="btn sm')}${prop.areas ? '<button type="button" class="lnk" data-act="areasback">חזרה לאזורים</button>' : ''}</div></div>`;
}
/* The break of the day, after its stop. It has no number and is not dragged: it is not a stop, and it goes with its stop.
   next: the stop that a row which is dropped here goes before */
const restHtml = (r, l, next) => `<div class="srow brk" data-act="daybreak" data-drop="rest" data-before="${esc(next ?? '')}" tabindex="0" role="button">
    <span class="sn ico">${ic('coffee', 15)}</span><div class="sm"><b>${esc(r.title)}</b><small>${r.to == null ? 'השעה לא ידועה' : 'עד ' + hourT(r.to, l.rough)}<span class="np"> · שינוי</span></small></div><div class="se"><b${r.from != null && l.rough ? ' class="est"' : ''}>${hourT(r.from, l.rough)}</b></div></div>`;
const estC = l => l.rough && l.arr != null ? ' class="est"' : '';
function stopsHtml(p, order, T, ended) {
  /* the point that only the phone knows has no address, and nothing to correct */
  const st = placeOf(p.start), lost = st.addr && !TRAVEL.placed(st);
  return `<div class="srow fix"><span class="sn ico">${ic(st.ic, 15)}</span><div class="sm"><b>${esc(st.name)}</b><small>יציאה</small></div><div class="se"><b>${hm(T.dep)}</b>${lost ? `<small class="un">${LOST}</small>` : ''}</div></div>`
    + order.map((id, i) => {
      const x = byId(id), l = T.legs[i] ?? {}; // a stop that was just added has no hours yet
      return (i < ended ? doneRow(x, i) : `<div class="srow${U.hov === id ? ' hov' : ''}" data-act="stop" data-id="${esc(id)}" draggable="${!PHONE.matches}" tabindex="0" role="button">
        <span class="sn">${i + 1}</span><div class="sm"><b title="${esc(who(x))}">${esc(who(x))}</b><small title="${esc(x.addr)}">${tagOf(x)}${x.pin ? PIN[x.pin] + ' · ' : ''}${esc(x.addr)}</small>${l.moved ? `<small class="mv">${movedChip(l)}<br>הובטח ללקוח ${toldT(l.moved)}</small>` : ''}</div>
        <div class="se"><b${estC(l)}>${hourT(l.arr, l.rough)}</b><small${TRAVEL.placed(x) ? '>' + driveT(l) : LOCATE.state(x) === 'ask' ? '>' + lostT(x) : ` class="un">${lostT(x)}`}</small></div>${ic('grip', 16, 'grip')}</div>`) + (T.rest?.after === id ? restHtml(T.rest, i < ended ? {} : l, order[i + 1]) : '');
    }).join('')
    + T.ends.map((e, i) => `<div class="srow fix"${i ? '' : ' data-drop="end"'}><span class="sn ico">${ic(PLACE[e.key].ic, 15)}</span><div class="sm"><b>${esc(PLACE[e.key].name)}</b><small>${e.key === 'home' ? 'סוף היום' : S.settings.home ? 'עצירה אחרונה לפני הבית' : 'סוף היום'}</small></div>
      <div class="se"><b${estC(e)}>${hourT(e.arr, e.rough)}</b><small${TRAVEL.placed(PLACE[e.key]) ? '>' + driveT(e) : ` class="un">${LOST}`}</small></div></div>`).join('')
    + (p.rest || ended === order.length ? '' : `<div class="brk-a np"><button type="button" class="lnk" data-act="daybreak">${ic('coffee', 15)}הוסף הפסקה</button></div>`);
}

/* ---- one stop ---- */
const backHtml = day => `<div class="meta"><button type="button" class="lnk" data-act="stopback">${ic('chevR', 14)}כל העצירות של ${dshort(day)}</button></div>`;
const editLink = x => `<button type="button" class="lnk" data-act="editstop" data-id="${esc(x.id)}">ערוך פרטים</button>`;
/* every stop can be copied, also one that is over, and of a closed day (rule 44) */
const copyB = (pri = '') => `<button type="button" class="btn${pri}" data-act="copyday">העתק ליום אחר</button>`;
/* also one that was delivered or failed, until the day is closed. The engine asks first, with the sum that goes. */
const delB = '<button type="button" class="btn dng" data-act="delstop">הסר עצירה</button>';
const moveHtml = `<button type="button" class="btn" data-act="moveday">העבר ליום אחר</button>${copyB()}${delB}`;

function stopPlanHtml(x) {
  const day = x.day, p = planOf(day), order = dayOrder(day), i = order.indexOf(x.id), ended = order.filter(id => byId(id).done).length, found = TRAVEL.placed(x);
  const T = timesFor(day, order), l = T.legs[i], late = x.told != null && l.arr != null && (l.arr + T.late < x.told || l.arr + T.late > x.told + 120);   /* as its message counts */
  drewHours(day, T);
  const seek = found ? '' : LOCATE.state(x), why = l.arr != null || x.kind !== 'transfer' ? '' /* its message says why */ : seek === 'ask' ? 'הכתובת עדיין בחיפוש במפה. כשהיא תימצא, שעת ההגעה וההודעה יופיעו כאן.' : seek ? 'החיפוש במפה לא הצליח, אז שעת ההגעה לא ידועה. אפשר לנסות שוב, או לתקן את הכתובת.' : !found ? GOOGLE.without() ? 'לעצירה הזו עוד אין מיקום על המפה, אז שעת ההגעה לא ידועה. ' + LATER() : TIMES.whyNone(x, order, T) : GOOGLE.without() ? 'לנקודה שלפני העצירה הזו עוד אין מיקום על המפה, אז שעת ההגעה לא ידועה. ' + LATER() : TIMES.whyNone(x, order, T);
  return `<div class="dp-h">${backHtml(day)}
      <div class="ttl"><span class="sn">${i + 1}</span><h1>${esc(who(x))}</h1></div><div class="sub">${esc(x.addr)} · <button type="button" class="lnk" data-act="editaddr">שינוי כתובת</button>${!found && x.addr && seek !== 'ask' && day >= TODAY && LOCATE.on() ? '<br><button type="button" class="lnk" data-act="findstop">חפש במפה</button>' : ''}${x.kind === 'transfer' && found || !MAP.picks || !ACT.placestop || GOOGLE.without() ? '' : ` · <button type="button" class="lnk" data-act="placestop">${found ? 'הזז את הנעץ' : 'מקם על המפה'}</button>`}</div>
      <div class="chips" style="flex-wrap:wrap">${found ? '' : `<span class="chip${seek === 'ask' ? '' : ' r'}">${lostT(x)}</span>`}${certChip(x) || '<span class="chip">בלי תעודה</span>'}${coChips(x)}${x.pin ? `<span class="chip">${PIN[x.pin]}</span>` : ''}${movedChip(l)}${certLink(x)}</div></div>
    <div class="dp-b" id="dp-b">
      <div class="dsec"><h3>זמנים${TIMES.howB(x.id)}</h3>${propOf(day) ? '<p class="msgw">המקום והשעות לפי הסדר החדש, שעוד לא אושר.</p>' : ''}${l.arr == null ? '' : stripHtml(day, T.are, true)}<dl class="kv"><dt>הגעה משוערת</dt><dd${estC(l)}>${hourT(l.arr, l.rough)}</dd>${l.moved?.to === null ? `<dt>הובטח ללקוח</dt><dd>${toldT(l.moved)}</dd>` : x.told == null ? '' : `<dt>הובטח ללקוח</dt><dd${late ? ' class="un"' : ''}>${hm(x.told)} עד ${hm(x.told + 120)}${late ? ' · מחוץ לטווח' : ''}</dd>`}<dt>נסיעה לפניה</dt><dd>${l.drive == null ? '—' : about(l.drive, l.roughDrive) + ' דק׳' + (l.typed ? ' · ידני' : '')}</dd>${TIMES.driveHtml(x)}
        <dt><label for="s-min">זמן בעצירה</label></dt><dd><input class="inp" type="number" id="s-min" min="0" max="180" step="5" value="${x.stopMin || p.stopMin}"> דק׳</dd>
        <dt><label for="s-pos">מקום בסדר</label></dt><dd><select class="inp" id="s-pos">${order.map((_, j) => j < ended ? '' : `<option value="${j + 1}"${j === i ? ' selected' : ''}>${j + 1}</option>`).join('')}</select> מתוך ${order.length}</dd>
        <dt><label for="s-pin">סדר במסלול</label></dt><dd><select class="inp" id="s-pin">${Object.entries(PINS).map(([k, t]) => `<option value="${k}"${k === x.pin ? ' selected' : ''}>${t}</option>`).join('')}</select></dd></dl>${why && `<p class="hint" style="margin-top:8px">${esc(why)}</p>`}${movedHtml(day, T, x.id)}</div>
      <div class="dsec"><h3>פרטים${editLink(x)}</h3><dl class="kv">${x.phone ? `<dt>טלפון</dt><dd>${telH(x.phone)}</dd>` : ''}
        <dt>דמי הובלה צפויים</dt><dd>${x.priv ? nis(x.priv) + (x.kind === 'transfer' ? '' : ' מהלקוח') : 'לא צוינו'}</dd>${cosOf(x).length ? `<dt>לחברה</dt><dd>${coLines(x)}</dd>` : ''}</dl></div>
      ${WA.section(x)}
      <div class="dsec"><h3><label for="s-note">הערה</label></h3><textarea class="inp" id="s-note" rows="2" placeholder="הערה לעצירה" dir="auto">${esc(noteOf(x))}</textarea></div>
      ${day === TODAY && p.state === 'plan' ? `<div class="dsec"><p class="hint">מסירה אפשר לרשום כאן אחרי «התחל» ${inApp()}.</p></div>` : ''}
    </div>
    <div class="dp-f">${DELIVERY.button(x, true)}${moveHtml}</div>`;
}

function stopPastHtml(x) {
  const debt = S.debts.find(d => d.stop === x.id), some = x.got > 0 && !x.paid;
  const st = !x.done ? '<span class="chip r">לא נרשמה מסירה</span>' : x.fail ? '<span class="chip r">נכשלה</span>' : !x.priv ? '' : x.paid ? '<span class="chip g">שולם</span>' : `<span class="chip r"><span class="due">${some ? 'שולם חלק' : 'לא שולם'}</span></span>`;
  const paid = x.paid ? 'שולם' : some ? `התקבלו ${nis(x.got)}${debt ? ', נשארו ' + nis(debt.amt) : ''}` : 'לא שולם', owes = x.done && x.priv > 0 && !x.paid, noCust = x.kind === 'transfer' && !x.priv;
  return `<div class="dp-h">${backHtml(x.day)}
      <div class="ttl"><h1>${esc(who(x))}</h1></div><div class="sub">${esc(x.addr)}</div>
      <div class="chips" style="flex-wrap:wrap">${certChip(x)}${coChips(x)}${st}${certLink(x)}${WA.chat(x)}</div></div>
    <div class="dp-b" id="dp-b">
      <div class="dsec"><h3>מסירה${planOf(x.day).state === 'closed' ? '' : editLink(x)}</h3><dl class="kv">${x.done ? `<dt>${x.fail ? 'נרשמה בשעה' : 'נמסרה בשעה'}</dt><dd>${x.t ? hm(x.t) : 'לא ידועה'}</dd>` : '<dt>מצב</dt><dd>לא נרשמה מסירה</dd>'}${x.fail ? `<dt>למה נכשלה</dt><dd>${esc(x.why || LOCK.veil(x.note) || 'לא נרשמה סיבה')}</dd>` : ''}
        ${x.phone ? `<dt>טלפון</dt><dd>${telH(x.phone)}</dd>` : ''}</dl></div>
      ${(x.fail || noCust) && !x.priv && !cosOf(x).length && !x.req ? '' : `<div class="dsec"><h3>כסף${fixLink(x)}</h3><dl class="kv">${noCust ? '' : `<dt>מהלקוח</dt><dd${owes ? ' class="due"' : ''}>${!x.priv ? 'בלי סכום' : !x.done ? nis(x.priv) : `${nis(x.priv)}${x.method ? ' · ' + esc(x.method) : ''} · ${paid}`}</dd>`}
        ${cosOf(x).length ? `<dt>לחברה</dt><dd>${coLines(x)}</dd>` : ''}
        ${x.req ? `<dt>חשבונית</dt><dd><span class="asked">${MARK.asked}</span> ${x.no ? 'מס׳ ' + esc(x.no) + ' · ' : ''}${x.sent ? 'נשלחה' : 'עוד לא נשלחה'}</dd>` : ''}</dl></div>`}
      ${x.note && !(x.fail && (!x.why || x.note === x.why)) ? `<div class="dsec"><h3>הערה</h3><p>${esc(LOCK.veil(x.note))}</p></div>` : ''}
    </div>
    <div class="dp-f">${x.fail ? copyB(' pri') : ''}${DELIVERY.button(x, !x.done)}${x.done ? `<button type="button" class="btn" data-act="xlrow">${ic('table', 16)}תיקון בטבלאות</button>${x.fail ? '' : copyB()}${planOf(x.day).state === 'closed' ? '' : delB}` : moveHtml}</div>`;
}

function drawMap() {
  const el = $('map');
  if (!el) return;
  const day = U.day, ds = dayStops(day), plan = isPlan(day);
  AREAS.paint(day);
  if (AREAS.on(day)) return paintNote();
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

let dragId = null, refused = 0;
const refuse = text => { say(text); refused = spoken; };
function bindDay() {
  const pn = $('dpanel'), day = U.day;
  if (!pn) return;
  if (U.props[day] && dayStops(day).length && !propOf(day)) delete U.props[day];   /* the phone wrote the same order, or closed the day */
  const on = (id, ev, fn) => { const el = $(id); if (el) el['on' + ev] = e => fn(e.target.value); };
  /* Out of the range nothing is saved, and it is said: a number that changes by itself is not what the mover typed. */
  const mins = v => { const m = +v; if (Number.isInteger(m) && m >= 1 && m <= 180) return m; soon(); refuse('זמן בעצירה הוא מספר שלם, בין 1 ל-180 דקות. הזמן לא השתנה.'); return 0; };
  /* what was refused here is not true any more once a later value was saved */
  const send = async (name, args, done) => { const r = await act(name, args, done); if (!r.ok) soon(); else if (refused === spoken) unsay(); };
  /* with what the panel showed: another device may have chosen otherwise while it was typed here, and then it is said */
  const p = planOf(day), stay = byId(U.stop)?.stopMin ?? 0, shown = { dep: p.depSet ? p.dep : '', stopMin: p.stopMin, start: p.start, end: p.end };
  const plan = (args, done) => send('setPlan', { day, ...args, was: { ...Object.fromEntries(Object.keys(args).map(k => [k, shown[k]])), ...('start' in args ? TIMES.seenStart(p) : {}) } }, done);
  const depart = v => {
    /* 24 hours, as the app shows them: 8, 830, 8:30 and 08.30 are all understood */
    const m = v.trim().match(/^(\d{1,2})[:.]?(\d{2})?$/), h = m ? +m[1] : 99, mi = m && m[2] ? +m[2] : 0, dep = pad(h) + ':' + pad(mi);
    soon();
    if (h > 23 || mi > 59) return refuse('השעה לא ברורה. כתוב שעה ודקות, למשל 08:30.');
    /* the usual hour is only shown until one is entered. Entering the same one looks like nothing, so it is said */
    const same = dep === planOf(day).dep;
    if (same && planOf(day).depSet) return;
    /* an hour that passed today is not saved (rule 21) */
    if (leavesToday(day) && h * 60 + mi < nowMin()) return ask(`השעה ${dep} כבר עברה`, 'אפשר לצאת עכשיו או לבחור שעה אחרת.', [
      ['צא עכשיו', '', () => plan({ dep: hm(nowMin()) })], ['שעה אחרת', '', () => $('p-dep')?.select()]]);
    plan({ dep }, same ? `שעת היציאה נשמרה: ${dep}.` : undefined);
  };
  on('p-dep', 'change', depart);
  /* the browser tells of no change when the hour that was typed is the one that was there */
  const depF = $('p-dep'), again = () => { if (typing.has(depF) && !p.depSet && depF.value === depF.defaultValue) { typing.delete(depF); depart(depF.value); } };
  if (depF) { depF.onblur = again; depF.onkeydown = e => { if (e.key === 'Enter') again(); }; }
  on('p-stop', 'change', v => { const m = v.trim() ? mins(v) : soon(); if (m) plan({ stopMin: m }); });
  on('p-start', 'change', v => v === TIMES.OTHER ? TIMES.startWindow(day) : TIMES.own(v) || plan({ start: v }));
  TIMES.bind();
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
  /* It does not move the stop, which waits for «עדכן מסלול» (rule 27). */
  on('s-pin', 'change', async v => {
    const id = U.stop, x = byId(id);
    const r = await act('setStop', { id, pin: v, was: { pin: x.pin } });
    if (!r.ok) return soon();
    /* an order that waits already takes the stop in too */
    if (U.props[day]) U.props[day] = { ...U.props[day], order: ENGINE.update(day, dayOrder(day)), kind: 'manual' };
    const waits = waitsOf(day).some(x => x.id === id);
    if (U.day === day && U.stop === id && waits) U.stop = null;
    if (!r.message) say(!waits ? 'הסימון נשמר.' : `הסימון נשמר. הסדר משתנה רק ב«${propOf(day) ? 'החל שינויים' : 'עדכן מסלול'}».`, r.undo && { label: 'בטל', run: () => act('undo', { token: r.undo }) });
    soon();
  });
  pn.onmouseover = e => { const r = e.target.closest('.srow[data-id],.df-row[data-id]'); MAP.hover(r ? r.dataset.id : null); };
  pn.onmouseleave = () => MAP.hover(null);
  /* dragging a row proposes a new order; nothing changes until «החל שינויים». Below the last row is the last place. */
  const target = e => {
    const r = e.target.closest?.('.srow'), rows = pn.querySelectorAll('.srow'), end = rows[rows.length - 1];
    return r ? (r.draggable || r.dataset.drop ? r : null) : e.target.id === 'dp-b' && e.clientY > end.getBoundingClientRect().bottom ? pn.querySelector('[data-drop=end]') ?? end : null;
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
    const id = dragId, before = r.contains(e.target) ? r.dataset.id ?? r.dataset.before : null;
    dragId = null;
    if (before === id) return clear();
    putBefore(id, before);
  };
  pn.ondragend = () => { dragId = null; clear(); };
  const putBefore = (id, before) => {
    const order = dayOrder(day).filter(i => i !== id);
    order.splice(before ? order.indexOf(before) : order.length, 0, id);
    setPending(day, order); paintDay();
  };
  if (PHONE.matches) slideRows(pn, putBefore);
}
/* A finger does not drag a row as a mouse does, so on a phone the row goes with the finger that holds its grip. The rest of the
   row still scrolls the list. The others make room for it, and it is the same proposal as a drag on a computer. */
function slideRows(pn, putBefore) {
  let slid = false;
  /* the finger that was lifted from the grip did not press the row */
  pn.onclick = e => { if (slid) { slid = false; e.stopPropagation(); } };
  pn.onpointerdown = e => {
    slid = false;
    const grip = e.target.closest('.grip'), row = grip?.closest('.srow[data-id]'), box = dayBox(pn);
    if (!row || !e.isPrimary || e.button) return;
    const rows = [...pn.querySelectorAll('.srow:has(.grip)')], from = rows.indexOf(row), y0 = e.clientY, top0 = box.scrollTop;
    let y = y0, to = from, frame = 0;
    const step = () => {
      /* near the edge of the list it goes on by itself */
      const v = box.getBoundingClientRect(), foot = pn.querySelector('.dp-f').getBoundingClientRect().top;
      box.scrollTop += y < v.top + 70 ? -8 : y > foot - 30 ? 8 : 0;
      const by = y - y0 + box.scrollTop - top0, mid = row.offsetTop + row.offsetHeight / 2 + by;
      row.style.transform = `translateY(${by}px)`;
      to = rows.filter(o => o !== row && o.offsetTop + o.offsetHeight / 2 < mid).length;
      /* the others make room where it will stand */
      rows.forEach((o, i) => { if (o !== row) o.style.transform = `translateY(${i > from && i <= to ? -row.offsetHeight : i < from && i >= to ? row.offsetHeight : 0}px)`; });
      frame = requestAnimationFrame(step);
    };
    const move = m => {
      if (m.pointerId !== e.pointerId) return;
      y = m.clientY;
      if (!slid && Math.abs(y - y0) > 5) { slid = true; row.classList.add('slide'); step(); }
    };
    const end = u => {
      if (u.pointerId !== e.pointerId) return;
      cancelAnimationFrame(frame);
      grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
      row.classList.remove('slide'); for (const o of rows) o.style.transform = '';
      if (slid && u.type === 'pointerup' && to !== from) putBefore(row.dataset.id, rows.filter(o => o !== row)[to]?.dataset.id ?? null);
    };
    grip.setPointerCapture(e.pointerId);
    grip.onpointermove = move; grip.onpointerup = grip.onpointercancel = end;
  };
}

/* ---- a phone shows the map as a strip above the list. A press opens it over the whole screen, and «רשימה» brings the list back ---- */
const mapBtn = big => big ? `${ic('lines', 18)}רשימה` : `${ic('fit', 18)}מפה`;
ACT.bigmap = b => {
  const big = b.closest('.dayp').classList.toggle('big');
  b.innerHTML = `<span>${mapBtn(big)}</span>`;
};
/* The map stood in another frame, or in none while a stop was open: all of the route is shown again. A few pixels of height, such as
   the browser's own bar that hides, leave it where the mover put it, and so does a window that has the map meanwhile. */
let mapSize = null;
function watchMap() {
  mapSize?.disconnect();
  if (!PHONE.matches) return;
  const el = $('map');
  let w = el.clientWidth, h = el.clientHeight;
  mapSize = new ResizeObserver(() => {
    const W = el.clientWidth, H = el.clientHeight, other = W !== w || Math.abs(H - h) > 120;
    if (!other) return;
    w = W; h = H;
    if (W && H && !$('f-map')) MAP.fit();
  });
  mapSize.observe(el);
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
/* what scrolls on a phone: the map with the list under it, or the list alone when the phone lies on its side */
const dayBox = pn => getComputedStyle(pn).overflowY === 'auto' ? pn : pn.parentElement;
let listTop = {}, propShown = false;
function paintDay() {
  const pn = $('dpanel');
  if (!pn) return render();
  if (PHONE.matches === !$('bigmap')) return drawView('day');   /* the window became a phone's, or stopped being one */
  if (U.stop && byId(U.stop)?.day !== U.day) U.stop = null;
  if (draft && (draft.held === 'line' ? !S.offline && !noteOpen() : !draft.held && draft.id !== U.stop)) saveNote();
  const b = $('dp-b'), top = b ? b.scrollTop : 0, scrolled = PHONE.matches ? dayBox(pn).scrollTop : 0, was = pn.dataset.at, now = pn.dataset.at = [U.day, U.stop, U.dtab].join();
  if ($('s-note')) $('s-note').onblur = null;   /* a repaint takes the field away, and that is not leaving it */
  dropAsking();
  pn.innerHTML = panelHtml(U.day);
  if ($('dp-b') && was === now) $('dp-b').scrollTop = top;
  /* on a phone the map, the head and the list move together. A stop opens at its top, and the list comes back where it was. */
  if (PHONE.matches && was !== now) {
    const box = dayBox(pn), [day, stop] = was.split(',');
    if (U.stop && !stop) listTop = { day: +day, at: scrolled };
    box.scrollTop = stop && !U.stop && listTop.day === U.day ? listTop.at : 0;
  }
  /* a new order is read before it is approved */
  const prop = PHONE.matches && pn.querySelector('.prop'), had = propShown; propShown = !!prop;
  if (prop && !had) prop.scrollIntoView({ block: 'nearest' });
  bindDay(); drawMap(); TIMES.refresh(); UPLOAD.paint();
  /* the button was off while it worked, and lost the keyboard */
  if (focusBack && document.activeElement === document.body) pn.querySelector('[data-act=retime]')?.focus({ preventScroll: true });
  focusBack = false;
}
/* what was pressed may be gone, and the keyboard goes on from the next thing to press */
function repainted(...acts) {
  paintDay();
  const at = document.activeElement;
  if (at && at !== document.body && at.isConnected) return;
  for (const a of acts) { const b = document.querySelector(`#view ${a}`); if (b && !b.disabled) return b.focus({ preventScroll: true }); }
}
P.day = {
  html() {
    return `<div class="dayp"><section class="dpanel" id="dpanel" data-at="${esc([U.day, U.stop, U.dtab].join())}" aria-label="העצירות של היום">${panelHtml(U.day)}</section>
      <div class="dmap"><div id="map"></div><div id="d-area"></div>
        <div class="mctl"><button type="button" data-act="mzoom" data-v="1.4" aria-label="התקרב">${ic('plus', 17)}</button><button type="button" data-act="mzoom" data-v="0.714" aria-label="התרחק">${ic('minus', 17)}</button><button type="button" data-act="mzoom" data-v="0" aria-label="הצג את כל המסלול">${ic('fit', 17)}</button></div>
        <div class="mnote"></div>${PHONE.matches ? `<button type="button" id="bigmap" data-act="bigmap"><span>${mapBtn(false)}</span></button>` : ''}</div></div>`;
  },
  mount() { bindDay(); drawMap(); UPLOAD.paint(); watchMap(); },
  repaint: soon,
};
ACT.mzoom = b => { const v = +b.dataset.v; v ? MAP.zoom(v) : MAP.fit(); };
ACT.dtab = b => { U.dtab = b.dataset.v; paintDay(); };
ACT.stop = b => { U.stop = b.dataset.id; paintDay(); };
ACT.stopback = () => { U.stop = null; paintDay(); };
ACT.retime = calcTimes;
/* why the stops of this day cannot be sorted by distance, or '' */
function unsorted(day) {
  const open = dayStops(day).filter(x => !x.done), lost = open.filter(x => !TRAVEL.placed(x)).length;
  if (open.length && lost === open.length) return GOOGLE.without() ? 'לאף עצירה של היום הזה עוד אין מיקום על המפה, ולכן אי אפשר לסדר לפי מרחק. ' + LATER() + ' אפשר גם לגרור את העצירות לסדר שלך.' : 'אף כתובת של היום לא אותרה על המפה, ולכן אי אפשר לסדר לפי מרחק. תקן את הכתובות, או גרור את העצירות לסדר שלך.';
  if (TRAVEL.placed(wayOf(day, planOrder(day)).points[0])) return '';
  return planOf(day).state === 'live' ? `המסלול כבר התחיל, והנקודה שהוא ממשיך ממנה ידועה רק ${inApp()}. אפשר לסדר אותו ${PHONE.matches ? 'שם' : 'באפליקציה'}, או לגרור כאן את העצירות לסדר אחר.` : 'אין נקודת התחלה על המפה. בחר מחסן, בית או כתובת אחרת כדי לסדר את המסלול.';
}
ACT.sort = () => {
  const day = U.day, best = bestOrder(day), no = unsorted(day);
  if (no) say(no);
  else if (best.join() === planOrder(day).join() && !waitsOf(day).length) { delete U.props[day]; say(dayStops(day).some(x => !x.done && (x.pin || x.told != null)) ? 'לא נמצא סדר טוב יותר ששומר על «ראשון», על «אחרון» ועל השעות שהובטחו ללקוחות.' : 'הסדר של עכשיו הוא הקצר ביותר. לא נמצא סדר שחוסך זמן.'); }
  else U.props[day] = { order: best, kind: 'best', by: sortedBy(day), was: planOrder(day) };
  U.dtab = 'stops'; U.stop = null; repainted('[data-act=propok]');
};
/* Turns the order that is shown, also one that waits. It waits for approval like every new order. */
ACT.reverse = () => {
  const day = U.day, had = propOf(day), order = turned(day);
  if (order.join() === dayOrder(day).join()) say('אין מה להפוך: «ראשון» ו«אחרון» נשארים במקומם.');
  else if (order.join() === planOrder(day).join() && !waitsOf(day).length) { delete U.props[day]; say('המסלול חזר לסדר של עכשיו.'); }
  else U.props[day] = { order, kind: 'reverse', was: had?.was ?? planOrder(day) };
  U.dtab = 'stops'; U.stop = null; paintDay();
};
ACT.propok = async () => {
  const day = U.day, prop = propOf(day), order = dayOrder(day);
  if (!prop) return;
  delete U.props[day];
  const calc = asksGoogle(day) && !/exact|none|typed/.test(hoursAre(day, order).is);
  const r = await act('setOrder', { day, order, was: prop.was, ...seenOf(day, prop), ...drivesOf(day, order) }, calc ? 'סדר העצירות עודכן. עכשיו כדאי לחשב זמנים.' : 'סדר העצירות עודכן');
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
