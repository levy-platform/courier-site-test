'use strict';
/* ---- the hours of one order of stops, and the shortest order ----
   The drives come from TRAVEL (travel.js), the hours from the app's own rule, ENGINE.times. */
const LATE = 20;   /* an hour that passed 20 minutes ago or more, on a day that has not left yet, counts from now (rule 21) */
const hourT = t => t == null ? '—' : hm(t);
const minuteOf = (day, t) => new Date(dayY(day), dayM(day) - 1, dayD(day), 0, t);
const nowMin = () => { const t = new Date(); return t.getHours() * 60 + t.getMinutes(); };
const leavesToday = day => planOf(day).state === 'plan' && day === ofDate(new Date());
/* the minute of the day the route leaves at */
function leaveAt(day) {
  const dep = toMin(planOf(day).dep || S.newDay.dep);
  return leavesToday(day) && nowMin() - dep >= LATE ? nowMin() : dep;
}
/* finished stops first, by the hour they ended: they are behind the mover wherever they stand in the list */
const driven = order => {
  const all = order.map(byId).filter(Boolean);
  return [...all.filter(x => x.done).sort((a, b) => a.t - b.t), ...all.filter(x => !x.done)].map(x => x.id);
};
/* Home is always the last point of the day. A day that ends at a warehouse stops there first, then goes home.
   Without a home address the day ends at the last stop (rule 18). */
const endsOf = day => { const e = planOf(day).end; return [...(e && e !== 'home' ? [e] : []), ...(S.settings.home ? ['home'] : [])]; };

/* The way that is still ahead, as TRAVEL takes it: from the start, or from the last stop that is finished. */
function wayOf(day, order) {
  const p = planOf(day), stops = driven(order).map(byId), n = stops.filter(x => x.done).length, last = stops[n - 1];
  return { points: [last ?? PLACE[p.start], ...stops.slice(n), ...(stops.length ? endsOf(day).map(k => PLACE[k]) : [])],
    at: minuteOf(day, last?.t || leaveAt(day)), stopMin: p.stopMin, behind: [PLACE[p.start], ...stops.slice(0, n)] };
}
/* Hours for one order of stops: arrival, minutes of driving before it, and the totals. An hour that rests on a place
   nobody located is null. known: every place ahead is located. whole: those behind too, so kms are all of the day's.
   sure: every drive ahead is Google's. o goes to TRAVEL.legs(). */
function timesFor(day, order, o) {
  const w = wayOf(day, order), at = minuteOf(day, leaveAt(day));
  const ahead = TRAVEL.legs(w.points, w.at, w.stopMin, o), legs = [...TRAVEL.legs(w.behind, at, w.stopMin, o), ...ahead];
  const T = ENGINE.times(day, driven(order), legs.map(l => ({ minutes: l.minutes, sure: l.sure })));
  return { ...T, dep: leaveAt(day),
    kms: Math.round(sum(legs.map(l => l.km ?? 0))), known: ahead.every(l => l.minutes != null), whole: legs.every(l => l.minutes != null), sure: ahead.every(l => l.sure) };
}
/* Two orders by one measure: Google's drives for both when all of them are known, the estimate for both otherwise. */
function compareOrders(day, a, b) {
  const two = o => [timesFor(day, a, o), timesFor(day, b, o)], real = two();
  return real.every(T => T.sure) ? real : two({ estimate: true });
}

/* The order «סדר מסלול» proposes, by the app's own rule: it keeps «ראשון», «אחרון» and the hours that customers were
   promised, and it is the order of now when nothing saves a minute. */
const bestOrder = day => ENGINE.best(day);
/* the minutes of the drives of an order, for the engine to judge it by the hours that are shown here */
const minutesOf = (day, order) => { const w = wayOf(day, order);
  return [...TRAVEL.legs(w.behind, minuteOf(day, leaveAt(day)), w.stopMin), ...TRAVEL.legs(w.points, w.at, w.stopMin)].map(l => ({ minutes: l.minutes, sure: l.sure })); };
