'use strict';
/* Drive times for the day planning screen, from Google, by the traffic expected at the hour each drive starts.
   - Nothing here asks Google by itself. load() is called when a day is opened, when the mover taps refresh, and after
     a change the mover made (rule 21 of the app).
   - Nothing here changes the order of the stops (rule 27).
   - A time that did not come from Google says so (sure: false), and after an address that was not located there is
     no hour at all, only null (rules 10 and 23).
   The estimate is the one of the app: apps/courier/lib/domain/eta/eta_engine.dart. */
const TRAVEL = (() => {
  const ROAD = 1.3, KMH = 40, MIN_LEG = 5, SAME_M = 100, NO_PLACE_MIN = 25;
  const NEAR = 30 * 60000;   /* an answer serves drives that start up to half an hour from the hour it was asked for */
  const WAIT = 8000;
  const JUST = 60000;        /* a refresh does not ask again for an answer younger than this: it would be the same one */
  const memory = new Map(), asking = new Map();
  let turn = 0, state = { state: 'idle', at: null };

  const placed = p => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
  const pair = (a, b) => [a.lat, a.lon, b.lat, b.lon].map(v => v.toFixed(5)).join();
  function meters(a, b) {
    const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2), t = Math.sin((b.lon - a.lon) * r / 2);
    return 2 * 6371000 * Math.asin(Math.sqrt(s * s + Math.cos(a.lat * r) * Math.cos(b.lat * r) * t * t));
  }
  const nearest = (a, b, at) => (memory.get(pair(a, b)) || [])
    .filter(x => Math.abs(x.at - at) <= NEAR)
    .sort((x, y) => Math.abs(x.at - at) - Math.abs(y.at - at))[0];

  function leg(from, to, departAt, o = {}) {
    if (!placed(from) || !placed(to)) return { minutes: null, km: null, path: null, source: 'unknown', sure: false };
    const m = meters(from, to);
    if (m < SAME_M) return { minutes: 0, km: 0, path: null, source: 'same', sure: true };
    const hit = o.estimate ? null : nearest(from, to, +departAt);
    if (hit) return { minutes: hit.minutes, km: hit.km, path: hit.path, source: 'google', sure: true };
    const km = m * ROAD / 1000;
    return { minutes: Math.max(MIN_LEG, Math.round(km / KMH * 60)), km, path: null, source: 'estimate', sure: false };
  }

  /* Walks one order of points. The first point is where the day starts. A point may hold stopMin, its own minutes at
     the stop. step() gets each drive with the hour it starts. That hour goes on past an unknown address, with the
     minutes the app uses there, only so that Google can be asked; the hours that are shown stop being known. */
  function* walk(points, departAt, stopMin) {
    let clock = +departAt, known = true;
    for (let i = 1; i < points.length; i++) {
      const l = yield { from: points[i - 1], to: points[i], at: clock };
      l.departAt = known ? new Date(clock) : null;
      known = known && l.minutes !== null;
      clock += (l.minutes ?? NO_PLACE_MIN) * 60000;
      l.arriveAt = known ? new Date(clock) : null;
      clock += ((points[i] && points[i].stopMin) || stopMin) * 60000;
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

  async function ask(from, to, at) {
    const id = pair(from, to) + '@' + Math.round(at / 60000);
    if (asking.has(id)) return asking.get(id);
    const job = (async () => {
      const maps = await GOOGLE.load();
      if (!maps) throw new Error('no map');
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
        const k = pair(from, to), path = (r.path || []).map(p => ({ lat: p.lat, lon: p.lng }));
        const kept = (memory.get(k) || []).filter(x => Math.abs(x.at - at) > NEAR);
        memory.set(k, [...kept, {
          at, got: Date.now(), minutes: Math.round(r.durationMillis / 60000),
          km: Number.isFinite(r.distanceMeters) ? r.distanceMeters / 1000 : meters(from, to) * ROAD / 1000,
          path: path.length > 1 ? path : null,
        }]);
      } finally { clearTimeout(clock); }
    })();
    asking.set(id, job);
    try { return await job; } finally { asking.delete(id); }
  }

  /* answered a moment ago, by this refresh for another order or by the one before it */
  const justAsked = (a, b, at) => (memory.get(pair(a, b)) || []).some(x => Date.now() - x.got < JUST && Math.abs(x.at - at) < JUST);

  /* Asks Google for the drives that are not known yet, one after the other, because each one starts when the one
     before it ended. {fresh: true} asks again for all of them,
     except one that was answered for the same minute less than a minute ago. Returns the same as legs(), or null when a newer
     load() took over, so that a slow answer never paints over a newer one. */
  async function load(points, departAt, stopMin, o = {}) {
    const mine = ++turn, w = walk(points, departAt, stopMin);
    /* a day that passed is never asked about: its hours are the ones that were written down */
    let refused = !GOOGLE.hasKey() || GOOGLE.failed() || +departAt < Date.now() - 86400000;
    state = { state: 'loading', at: state.at };
    for (let s = w.next(); !s.done;) {
      const { from, to, at } = s.value;
      let l = leg(from, to, at);
      if (!refused && (l.source === 'estimate' || o.fresh && l.source === 'google' && !justAsked(from, to, at))) {
        /* One refusal (no quota left, no network) ends the asking: the rest would be refused too. */
        try { await ask(from, to, at); } catch { refused = true; }
        if (mine !== turn) return null;
        l = leg(from, to, at);
      }
      s = w.next(l);
    }
    const out = legs(points, departAt, stopMin);
    state = { state: !refused && out.every(l => l.hourSure) ? 'google' : 'estimate', at: refused ? state.at : new Date() };
    return out;
  }

  /* The road between two points at any hour, for the map's line. */
  const road = (a, b) => placed(a) && placed(b) ? (memory.get(pair(a, b)) || []).map(x => x.path).filter(Boolean).pop() || null : null;

  const forget = () => { turn++; memory.clear(); state = { state: 'idle', at: null }; };
  return { forget, leg, legs, load, road, placed, status: () => ({ ...state }) };
})();
