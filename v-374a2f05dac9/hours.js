'use strict';
/* ---- the hours of one order of stops, and the shortest order ----
   The drives come from TRAVEL (travel.js), the hours from the app's own rule, ENGINE.times. */
const LATE = 20;   /* an hour that passed 20 minutes ago or more, on a day that has not left yet, counts from now (rule 21) */
/* An hour or minutes that did not come from Google: «≈» on its left, also in the middle of Hebrew. Plain text, so it goes everywhere. */
const about = (text, rough) => rough ? `\u2066≈${text}\u2069` : String(text);
const hourT = (t, rough) => t == null ? '—' : about(hm(t), rough);
/* an hour that rests on an address that was not located is not known. The overview and the day say it in the same words */
const finishT = T => T.finish == null ? 'שעת הסיום לא ידועה' : 'סיום משוער ' + hourT(T.finish, T.rough);
const minuteOf = (day, t) => new Date(dayY(day), dayM(day) - 1, dayD(day), 0, t);
const nowMin = () => { const t = new Date(); return t.getHours() * 60 + t.getMinutes(); };
const leavesToday = day => planOf(day).state === 'plan' && day === ofDate(new Date()) && (S.env !== 'demo' || day === TODAY);   /* the demo's today is not the clock's */
/* the minute of the day the route leaves at */
function leaveAt(day) {
  const dep = toMin(planOf(day).dep || S.newDay.dep);
  return leavesToday(day) && nowMin() - dep >= LATE ? nowMin() : dep;
}
const stopsDone = day => dayStops(day).some(x => x.done);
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
/* ---- are the hours of this order exact? Every screen that shows one asks here ----
   They are when Google was asked about this very route, by a press on «חשב זמנים», and not too long ago.
   is: exact · part: Google did not answer about all of it, and only the first `good` drives are its own · old · changed: another route of
   this day was calculated · order: the same stops were, in another order · never · guess: this day cannot be asked about · none: there is no hour ahead to calculate. */
const asksGoogle = day => GOOGLE.hasKey() && (day >= TODAY || planOf(day).state === 'live');   /* a day that passed without leaving has no traffic. A route that left goes on after midnight (rule 24) */
const freshFor = day => (day === TODAY || planOf(day).state === 'live' ? 30 : 12 * 60) * 60000;
/* what the hours rest on, and not the minute of now. After the dot: the same in any order */
const wayKey = (day, order) => { const w = wayOf(day, order), parts = [planOf(day).dep || S.newDay.dep, ...w.points.map(p => [p?.lat, p?.lon, p?.stopMin || w.stopMin].join())]; return TRAVEL.mark(parts.join('|')) + '.' + TRAVEL.mark(parts.sort().join('|')); };
function hoursAre(day, order) {
  /* first the calculation: after the page was loaded again its drives come back with it */
  const w = wayOf(day, order), key = wayKey(day, order), r = TRAVEL.noted(day, key, w.points), all = TRAVEL.legs(w.points, w.at, w.stopMin), lost = all.findIndex(l => l.minutes === null), way = lost < 0 ? all : all.slice(0, lost);
  if (!way.length || !order.some(id => byId(id)?.done === false)) return { is: 'none', good: 0 };
  if (!asksGoogle(day)) return { is: 'guess', good: 0 };
  const others = TRAVEL.noted(day), parts = key.split('.')[1];
  if (!r) return { is: !others.length ? 'never' : others.some(k => k.split('.')[1] === parts) ? 'order' : 'changed', good: 0 };
  const late = Date.now() - r.at > freshFor(day);
  if (!r.whole) return late ? { is: 'never', good: 0 } : { is: 'part', good: r.good, at: r.at };
  /* a day that counts from now moves away from the hour that was asked about */
  return late || !way.every(l => l.sure) ? { is: 'old', good: 0, at: r.at } : { is: 'exact', good: way.length, at: r.at };
}
/* the hour of a calculation, with its date when that was another day */
const whenT = at => `${ofDate(at) === ofDate(new Date()) ? '' : dshort(ofDate(at)) + ', '}${pad(at.getHours())}:${pad(at.getMinutes())}`;

/* Hours for one order of stops: arrival, minutes of driving before it, and the totals. An hour that rests on a place
   nobody located is null. known: every place ahead is located. whole: those behind too, so kms are all of the day's.
   sure: every drive ahead is Google's. are: hoursAre(). rough, of each hour ahead, and roughDrive, of the minutes before it: it is
   shown with «≈». rough of all: the finish is. o goes to TRAVEL.legs(). */
function timesFor(day, order, o) {
  const w = wayOf(day, order), at = minuteOf(day, leaveAt(day)), are = hoursAre(day, order);
  const ahead = TRAVEL.legs(w.points, w.at, w.stopMin, o), legs = [...TRAVEL.legs(w.behind, at, w.stopMin, o), ...ahead];
  const T = ENGINE.times(day, driven(order), legs.map(l => ({ minutes: l.minutes, sure: l.sure })));
  const n = legs.length - ahead.length, exact = i => i - n < are.good;   /* those behind always are */
  const marked = (l, i) => ({ ...l, rough: !(exact(i) && l.sure), roughDrive: !(exact(i) && legs[i]?.sure) });
  const out = T.legs.map(marked), ends = T.ends.map((e, i) => marked(e, out.length + i));
  /* late: the entered hour is behind by so many minutes, and the hours still count from it. A message never does (rule 10) */
  const late = leavesToday(day) && !stopsDone(day) ? Math.max(0, nowMin() - leaveAt(day)) : 0;
  return { ...T, legs: out, ends, are, late, rough: [...out, ...ends].some(l => l.rough), dep: leaveAt(day),
    kms: Math.round(sum(legs.map(l => l.km ?? 0))), known: ahead.every(l => l.minutes != null), whole: legs.every(l => l.minutes != null), sure: ahead.every(l => l.sure) };
}
/* Two orders by one measure: Google's drives for both when all of them are known (real), the estimate for both otherwise.
   rough: the hours of one of them are shown with «≈», so what is between them is about too. */
function compareOrders(day, a, b) {
  const two = o => [timesFor(day, a, o), timesFor(day, b, o)], [was, now] = two(), real = was.sure && now.sure;
  const [base, T] = real ? [was, now] : two({ estimate: true });
  return { base, T, real, rough: !real || was.rough || now.rough };
}

/* The order «סדר מסלול» proposes, by the app's own rule: it keeps «ראשון», «אחרון» and the hours that customers were
   promised, and it is the order of now when nothing saves a minute. */
const bestOrder = day => ENGINE.best(day);
const turned = day => ENGINE.reverse(day, dayOrder(day));
/* the minutes of the drives of an order, for the engine to judge it by the hours that are shown here. sure: they are shown
   without «≈». measured: they are Google's all the same, of a calculation that is not up to date */
const minutesOf = (day, order) => { const w = wayOf(day, order), { good } = hoursAre(day, order);
  return [...TRAVEL.legs(w.behind, minuteOf(day, leaveAt(day)), w.stopMin).map(l => ({ minutes: l.minutes, sure: l.sure })),
    ...TRAVEL.legs(w.points, w.at, w.stopMin).map((l, i) => ({ minutes: l.minutes, sure: l.sure && i < good, measured: l.sure }))]; };
