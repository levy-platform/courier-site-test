'use strict';
/* ---------- יום: עצירות שמחכות לשיבוץ, ומי יוצא מהטווח שהובטח לו ----------
   What a new order needs beside day.js (rule 27). The rules are the app's, through ENGINE.update and ENGINE.breaks. */

/* the names of the orders that a button gives. One that was dragged has none. */
const ORDERS = { best: 'סדר מוצע', update: 'עדכון המסלול', areas: 'סידור לפי אזורים', reverse: 'סדר הפוך' };

/* Stops that were added or changed after the order was chosen, here or on the phone. Both keep the same marks. */
const waitsOf = day => isPlan(day) ? (planOf(day).pending ?? []).map(byId).filter(Boolean) : [];
function tagOf(x) {
  const at = AREAS.of(x.day, x.id), p = planOf(x.day), area = at < 0 ? '' : `אזור ${at + 1} · `;
  return area + (!isPlan(x.day) || !p.pending?.includes(x.id) ? '' : p.added?.includes(x.id) ? 'נוספה · ' : 'השתנתה · ');
}
function waitHtml(day) {
  const n = waitsOf(day).length;
  return !n ? '' : `<div class="prop wt"><b>${many(n, 'עצירה אחת עוד לא שובצה במסלול', 'עצירות עוד לא שובצו במסלול')}</b><p>«עדכן מסלול»: רק מה שהשתנה משובץ. סדר השאר נשמר.</p>
    <div><button type="button" class="btn pri sm" data-act="update">עדכן מסלול</button><button type="button" class="btn sm" data-act="sort">סדר הכול מחדש</button></div></div>`;
}
/* «ראשון» and «אחרון» need no distances */
const cannotUpdate = day => waitsOf(day).every(x => x.pin) ? '' : unsorted(day);
const proposed = day => ({ order: ENGINE.update(day), kind: 'update', by: sortedBy(day), was: planOrder(day), waits: waitKey(day) });
/* The result waits for «החל שינויים» like every new order, also when each stop stays where it is. */
ACT.update = () => {
  const day = U.day, waits = waitsOf(day);
  if (!waits.length) return paintDay();
  const no = cannotUpdate(day);
  if (no) say(no); else U.props[day] = proposed(day);
  U.dtab = 'stops'; U.stop = null; repainted('[data-act=propok]');
};
/* Another stop began to wait while the proposal is on the screen: it gets a place in it too, or else it would be the last
   one and marked as placed. An order that cannot be made any more goes. */
const waitKey = day => waitsOf(day).map(x => [x.id, x.lat, x.lon, x.pin].join()).join(';');
function refit(day) {
  const prop = U.props[day];
  if (prop?.kind !== 'update' || prop.waits === waitKey(day)) return;
  if (waitsOf(day).length && !cannotUpdate(day)) U.props[day] = { ...proposed(day), was: prop.was }; else delete U.props[day];
}
/* A stop that nobody located was only put after the others. */
function lostHtml(day, prop) {
  const lost = prop.kind === 'manual' ? [] : waitsOf(day).filter(x => !x.pin && !TRAVEL.placed(x));
  return lost.map(x => `<p class="late">הכתובת של ${esc(who(x))} לא אותרה, ולכן אי אפשר לשבץ את העצירה לפי מיקום. תקן את הכתובת, או גרור אותה ברשימה.</p>`).join('');
}

/* ---- the customers that the shown order takes out of the hours they were promised ---- */
const drivesOf = (day, order) => ({ legs: minutesOf(day, order), legsNow: minutesOf(day, planOrder(day)) });
const breaksOf = day => ENGINE.breaks(day, dayOrder(day), drivesOf(day, dayOrder(day)));
const lateHtml = late => !late.length ? '' : `<div class="late"><b>מחוץ לטווח שהובטח ללקוח</b>${late.map(b => `<span>${esc(b.text)}</span>`).join('')}</div>`;
/* What the mover saw before the press: the engine asks only about a customer that was not in the box, and refuses when another
   device added or moved a stop that is not on the screen yet. */
const seenOf = (day, prop) => ({ ...(prop.kind === 'update' && { kind: 'update' }), waits: waitsOf(day).map(({ id, lat, lon, pin }) => ({ id, lat, lon, pin })),
  pins: Object.fromEntries(dayStops(day).map(x => [x.id, x.pin || ''])), agreed: (prop.shown ?? []).map(({ id, told, arr }) => ({ id, told, arr })) });
