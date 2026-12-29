'use strict';
/* Drive times for the day planning screen, from Google, by the traffic expected at the hour each drive starts.
   - Nothing here asks Google by itself. load() is called only by the press on «חשב זמנים»: each question is paid for.
   - Nothing here changes the order of the stops (rule 27).
   - A time that did not come from Google says so (sure: false), and after an address that was not located there is
     no hour at all, only null (rules 10 and 23).
   - A point may hold `typed`, the minutes that the mover typed for the drive to it. They are known also when an address was not
     located, they are not an estimate, and Google is not asked about that drive (rules 21 and 23).
   The estimate is the one of the app: apps/courier/lib/domain/eta/eta_engine.dart. */
const TRAVEL = (() => {
  const ROAD = 1.3, KMH = 40, MIN_LEG = 5, SAME_M = 100, NO_PLACE_MIN = 25;
  const NEAR = 30 * 60000;   /* an answer serves drives that start up to half an hour from the hour it was asked for */
  const WAIT = 8000;
  const JUST = 60000;        /* «חשב שוב» does not ask again for an answer younger than this: it would be the same one */
  const AGAIN = 10 * 60000;  /* and one that was put aside, because the others did not come, serves the next press this long */
  const memory = new Map(), aside = new Map(), asking = new Map();
  const notes = new Map();   /* day: the routes that were calculated for it, by their key */
  let turn = 0, visit = 0, denied = false;

  const placed = p => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
  const pair = (a, b) => [a.lat, a.lon, b.lat, b.lon].map(v => v.toFixed(5)).join();
  function meters(a, b) {
    const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2), t = Math.sin((b.lon - a.lon) * r / 2);
    return 2 * 6371000 * Math.asin(Math.sqrt(s * s + Math.cos(a.lat * r) * Math.cos(b.lat * r) * t * t));
  }
  const nearest = (a, b, at, map = memory) => (map.get(pair(a, b)) || [])
    .filter(x => Math.abs(x.at - at) <= NEAR)
    .sort((x, y) => Math.abs(x.at - at) - Math.abs(y.at - at))[0];

  /* the answer to one question. It takes the place of the one for the same hour of the day */
  function put(map, a, b, x) { const k = pair(a, b); map.set(k, [...(map.get(k) || []).filter(y => Math.abs(y.at - x.at) > NEAR), x]); }

  function leg(from, to, departAt, o = {}) {
    if (to?.typed != null) return { minutes: to.typed, km: placed(from) && placed(to) ? meters(from, to) * ROAD / 1000 : null, path: null, source: 'manual', sure: true };
    if (!placed(from) || !placed(to)) return { minutes: null, km: null, path: null, source: 'unknown', sure: false };
    const m = meters(from, to);
    if (m < SAME_M) return { minutes: 0, km: 0, path: null, source: 'same', sure: true };
    const hit = o.estimate ? null : nearest(from, to, +departAt);
    if (hit) return { minutes: hit.minutes, km: hit.km, path: hit.path, source: 'google', sure: true, at: hit.at, got: hit.got };
    const km = m * ROAD / 1000;
    return { minutes: Math.max(MIN_LEG, Math.round(km / KMH * 60)), km, path: null, source: 'estimate', sure: false };
  }

  /* Walks one order of points. The first point is where the day starts. A point may hold stopMin, its own minutes at
     the stop, and rest, the minutes of the break after it. step() gets each drive with the hour it starts. That hour goes on past an unknown address, with the
     minutes the app uses there, only to find an answer that is here already; it is not known any more. */
  function* walk(points, departAt, stopMin) {
    let clock = +departAt, known = true;
    for (let i = 1; i < points.length; i++) {
      const l = yield { from: points[i - 1], to: points[i], at: clock, known };
      l.departAt = known ? new Date(clock) : null;
      known = known && l.minutes !== null;
      clock += (l.minutes ?? NO_PLACE_MIN) * 60000;
      l.arriveAt = known ? new Date(clock) : null;
      clock += (((points[i] && points[i].stopMin) || stopMin) + (points[i]?.rest || 0)) * 60000;
    }
  }

  /* The drives of one order, at once, from what is already known. {estimate: true} leaves Google's answers out, so
     that two orders can be compared by the same measure. */
  function legs(points, departAt, stopMin, o) {
    const out = [], w = walk(points, departAt, stopMin);
    let sure = true;
    for (let s = w.next(); !s.done;) {
      const l = leg(s.value.from, s.value.to, s.value.at, o);
      sure = l.hourSure = l.sure && sure;   /* one estimate on the way makes every later hour an estimate */
      out.push(l);
      s = w.next(l);
    }
    return out;
  }

  async function ask(maps, from, to, at) {
    const id = pair(from, to) + '@' + Math.round(at / 60000);
    if (asking.has(id)) return asking.get(id);
    const job = (async () => {
      const request = {
        origin: { lat: from.lat, lng: from.lon }, destination: { lat: to.lat, lng: to.lon },
        travelMode: 'DRIVING', routingPreference: 'TRAFFIC_AWARE_OPTIMAL', polylineQuality: 'OVERVIEW',
        /* A plain line only. Traffic on the line itself may be billed at a higher price. */
        fields: ['durationMillis', 'distanceMeters', 'path'],
      };
      if (at > Date.now()) request.departureTime = new Date(at);
      let clock;
      const late = new Promise((_, no) => { clock = setTimeout(() => no(new Error('no answer')), WAIT); });
      try {
        const { routes } = await Promise.race([maps.routes.Route.computeRoutes(request), late]);
        const r = routes && routes[0];
        if (!r || !Number.isFinite(r.durationMillis) || r.durationMillis < 0) return;   /* no road there: stays an estimate */
        const path = (r.path || []).map(p => ({ lat: p.lat, lon: p.lng }));
        return {
          at, got: Date.now(), minutes: Math.round(r.durationMillis / 60000),
          km: Number.isFinite(r.distanceMeters) ? r.distanceMeters / 1000 : meters(from, to) * ROAD / 1000,
          path: path.length > 1 ? path : null,
        };
      } finally { clearTimeout(clock); }
    })();
    asking.set(id, job);
    try { return await job; } finally { asking.delete(id); }
  }

  /* answered a moment ago, by the press before this one */
  const justAsked = (a, b, at) => (memory.get(pair(a, b)) || []).some(x => Date.now() - x.got < JUST && Math.abs(x.at - at) < JUST);

  /* Asks Google for the drives that are not known yet, one after the other, because each one starts when the one
     before it ended. {older: ms} asks again for an answer that is older than that, and {fresh: true} for all of them,
     except one that was answered for the same minute less than a minute ago. A drive after a place that was not located
     is never asked about: nobody knows when it starts.
     {all: true}: the hours that are shown stay as they are until every new answer came. Then the new ones take their place
     together, and never some of them, because hours that rest on two calculations are of neither.
     still(): is anybody still waiting for this route? It is looked at before each question is sent.
     Returns the same as legs(), with what came of it: good, how many drives from the start are Google's and not old;
     whole, is that all of them up to a place that was not located; missed, was there a question without an answer.
     Null when a newer load() or stop() took over, so that a slow answer never paints over a newer one. */
  async function load(points, departAt, stopMin, o = {}) {
    const mine = ++turn, here = visit, w = walk(points, departAt, stopMin), came = [];
    const waited = () => mine === turn && (!o.still || o.still());
    const old = l => !!l.got && Date.now() - l.got > (o.older ?? Infinity);
    /* a day that passed is never asked about: its hours are the ones that were written down */
    let refused = !GOOGLE.hasKey() || shut() || +departAt < Date.now() - 86400000, missed = false, maps;
    for (let s = w.next(); !s.done;) {
      const { from, to, at, known } = s.value;
      let l = leg(from, to, at);
      if (known && (l.source === 'estimate' || old(l) || o.fresh && l.got && !justAsked(from, to, at))) {
        let x = o.all && nearest(from, to, at, aside);
        if (x && Date.now() - x.got > AGAIN) x = null;
        /* One refusal (no quota left, no network) ends the asking: the rest would be refused too. */
        if (!x && !refused) try {
          maps ??= await GOOGLE.load();
          if (!waited()) return null;
          if (!maps) throw new Error('no map');
          x = await ask(maps, from, to, at);
          if (x && here === visit) put(o.all ? aside : memory, from, to, x);   /* it was paid for, also when nobody waits any more */
          refused = !!o.all && !x;
        } catch (e) { refused = true; denied ||= here === visit && /DENIED/.test(`${e?.code} ${e?.message}`); }
        if (!waited()) return null;
        missed ||= refused && !x;
        if (!o.all) l = leg(from, to, at);
        else if (x) { came.push([from, to, x]); l = { ...l, minutes: x.minutes }; }
      }
      s = w.next(l);
    }
    if (!(o.all && missed)) { for (const c of came) put(memory, ...c); if (came.length) aside.clear(); }
    const out = legs(points, departAt, stopMin), lost = out.findIndex(l => l.minutes === null), way = lost < 0 ? out : out.slice(0, lost);
    const bad = way.findIndex(l => !l.sure || old(l)), good = o.all && missed ? 0 : bad < 0 ? way.length : bad;
    return Object.assign(out, { good, whole: good === way.length, missed });
  }
  /* Whoever waits for load() gets null, and the drives that were not asked about yet are not. */
  const stop = () => { turn++; };

  /* Google said no to the page itself, and not to one question. Only loading the page again may help. */
  const shut = () => GOOGLE.failed() || denied;

  /* The last calculation of each route of a day: {at, good, whole}. Without a key: the keys of all those of the day. */
  function note(day, key, got) {
    recall();
    if (!notes.has(day)) notes.set(day, new Map());
    const r = { at: new Date(), good: got.good, whole: got.whole };
    notes.get(day).set(key, r);
    kept[day] = { key, at: +r.at, good: r.good, whole: r.whole, legs: [...got].slice(0, r.good).map(l => l.got ? [l.at, l.got, l.minutes, Math.round(l.km * 10) / 10] : null) };
    keep();
  }
  function noted(day, key, points) {
    recall();
    if (key === undefined) return [...notes.get(day)?.keys() ?? []];
    const r = notes.get(day)?.get(key) ?? null;
    if (r?.legs && points) { r.legs.forEach((l, i) => l && put(memory, points[i], points[i + 1], { at: l[0], got: l[1], minutes: l[2], km: l[3], path: null })); delete r.legs; }
    return r;
  }

  /* ---- loading the page again does not pay again ----
     This tab keeps the last calculation of each day until it is closed or the person leaves: hours, minutes and kilometers,
     and a mark by which the same route is known again. No name, no address and no point of the map. */
  const NAME = 'times', DAY = 12 * 3600000;
  let kept = {}, read = false;
  /* one way: the same words always give the same mark, and nothing is read out of it */
  function mark(text) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (const c of String(text)) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); }
    a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  function keep() {
    for (const d of Object.keys(kept)) if (Date.now() - kept[d].at > DAY) delete kept[d];
    try { sessionStorage.setItem(NAME, JSON.stringify({ who: mark(person), days: kept })); } catch { /* a browser that keeps nothing */ }
  }
  function recall() {
    if (read) return;
    read = true;
    try {
      const k = JSON.parse(sessionStorage.getItem(NAME));
      if (k?.who !== mark(person)) return sessionStorage.removeItem(NAME);
      for (const [day, r] of Object.entries(k.days)) if (Date.now() - r.at <= DAY) { kept[day] = r; notes.set(+day, new Map([[r.key, { at: new Date(r.at), good: r.good, whole: r.whole, legs: r.legs }]])); }
    } catch { /* nothing was kept, or not by this page */ }
  }

  /* The road between two points at any hour, for the map's line. */
  const road = (a, b) => placed(a) && placed(b) ? (memory.get(pair(a, b)) || []).map(x => x.path).filter(Boolean).pop() || null : null;

  /* every calculation of a day: [key, {at, good, whole}] */
  const all = day => [...(notes.get(day) ?? [])];
  const forget = () => {
    stop(); visit++; memory.clear(); aside.clear(); notes.clear(); denied = false; kept = {}; read = true;
    try { sessionStorage.removeItem(NAME); } catch { /* a browser that keeps nothing */ }
  };
  return { all, forget, leg, legs, load, mark, note, noted, road, placed, shut, stop };
})();
