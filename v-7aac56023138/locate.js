'use strict';
/* The place on the map of an address that was typed, from Google, with the site's own key.
   - Google answers an address it does not know with one that it does: «הרצל 1, חולון» came back in Tel Aviv, as an
     exact answer. So an answer counts only when it is in the city that was typed, by the comparison of the app
     (ENGINE.sameAddress). An hour computed from another city would be told to a customer (rule 23).
   - Google is asked little: once for an address, a few at a time, and what it said is kept until the page is closed.
   - Nothing here ever fails: without a key or an answer there is no place, and saving goes on without one.
   - A certificate that was approved before its answer came does not lose it: later() goes on and writes the place. */
const LOCATE = (() => {
  const WAIT = 6000, SEEN = 400, AT_ONCE = 3;
  const STREET = ['street_address', 'premise', 'subpremise', 'route', 'intersection'];
  const memory = new Map(), asking = new Map(), going = new Map();   /* address: {lat, lon, found, not?}, or null when it is not on the map */
  let refused = false, visit = 0;   /* visit: another number for whoever signs in next */

  const demo = () => S.env === 'demo';
  const on = () => demo() || !refused && GOOGLE.hasKey() && !GOOGLE.failed();
  const clean = text => String(text ?? '').trim().replace(/\s+/g, ' ');
  /* what is known without asking: a place, null for one that is not on the map, undefined when it was not answered */
  const known = address => memory.get(clean(address));

  /* What in the answer is not what was typed: 'none' when it has no house number, 'other' when it is another number,
     'street' when the street has another name, or '' */
  function differs(typed, city, route, number) {
    if (!route || !ENGINE.sameAddress(typed, city, route)) return 'street';
    const wanted = (typed.split(',').find(p => /\d/.test(p)) || '').match(/\d+/g);
    return !wanted || wanted.includes(/\d+/.exec(number)?.[0]) ? '' : number ? 'other' : 'none';
  }

  /* The first answers, as the app looks at them: a street or a house, in the city that was typed. The one that is
     exactly what was typed goes before the others. */
  function pick(results, typed) {
    let near = null;
    for (const r of (results || []).slice(0, 3)) {
      const part = type => r.address_components?.find(c => c.types?.includes(type))?.long_name || '';
      const lat = r.geometry?.location?.lat?.(), lon = r.geometry?.location?.lng?.();
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || r.geometry.location_type === 'APPROXIMATE') continue;
      if (!r.types?.some(t => STREET.includes(t)) || !part('locality')) continue;
      if (!ENGINE.sameAddress(typed, part('locality'), r.partial_match ? part('route') : null)) continue;
      const p = { lat, lon, found: r.formatted_address || typed }, not = differs(typed, part('locality'), part('route'), part('street_number'));
      if (!not) return p;
      near ??= { ...p, not };
    }
    return near;
  }

  /* What was found, in words. A street without the house is said to be only that: the hour is counted to there. */
  const text = p => ({ none: 'מספר הבית לא נמצא במפה, רק הרחוב: ', other: 'במפה נמצא מספר בית אחר: ', street: 'במפה נמצא שם רחוב אחר: ' }[p.not] ?? 'נמצא במפה: ') + p.found;

  /* The demo has no key. A street of the cities it knows gets a place near the middle of the city. */
  function invent(typed) {
    const city = Object.values(CITY).find(c => ENGINE.sameAddress(typed, c[2], null));
    const street = clean(/^[^,]*?\d+[א-ת]?(?![א-ת\d])/.exec(typed)?.[0] ?? typed.split(',')[0]);
    if (!city || !street || street === city[2] || typed.includes('לא קיים')) return null;
    let h = 7;
    for (const ch of street) h = (h * 31 + ch.charCodeAt(0)) % 9973;
    return { lat: city[1] + (Math.floor(h / 21) % 21 - 10) * .0009, lon: city[0] + (h % 21 - 10) * .0011, found: `${street}, ${city[2]}` };
  }

  async function google(typed, full) {
    const by = visit, maps = await GOOGLE.load(), keep = place => { if (by === visit) memory.set(typed, place); };
    if (!maps || by !== visit) return;
    const Geocoder = maps.Geocoder ?? (await maps.importLibrary('geocoding')).Geocoder;
    try {
      const { results } = await new Geocoder().geocode({
        address: /ישראל|israel/i.test(full) ? full : full + ', ישראל', region: 'IL',
        language: /[א-ת]/.test(full) ? 'he' : 'en',   /* the city comes back in the letters it is compared in */
      });
      keep(pick(results, typed));
    } catch (e) {
      const why = `${e?.code} ${e?.message}`;
      if (why.includes('ZERO_RESULTS')) keep(null);
      else if (why.includes('REQUEST_DENIED')) refused = true;
      /* no network, or no more for today: not an answer about the address, so it is not kept */
    }
  }

  async function search(typed, full) {
    if (memory.has(typed) || !on()) return;
    if (demo()) { memory.set(typed, invent(typed)); return; }
    let clock;
    const late = new Promise(done => { clock = setTimeout(done, WAIT); });
    /* an answer that comes later than that is still kept, for the next time, and until it comes it is not asked again */
    if (!going.has(typed)) going.set(typed, google(typed, full).finally(() => going.delete(typed)));
    try { await Promise.race([going.get(typed), late]); } finally { clearTimeout(clock); }
  }

  /* A few searches at a time: one that is slow does not hold the others, and Google refuses a burst. */
  const line = [];
  let running = 0;
  const inTurn = job => new Promise(done => { line.push(() => job().catch(e => console.warn(e)).finally(() => { running--; done(); next(); })); next(); });
  function next() { while (running < AT_ONCE && line.length) { running++; line.shift()(); } }

  /* A promise of {lat, lon, found: the address as Google wrote it}, or null. */
  async function find(address) {
    const typed = clean(address);
    try {
      if (!typed || !on()) return null;
      const about = ENGINE.address(typed);
      if (about.site) return { ...about.site, found: typed };   /* a depot or a showroom: the app knows where it is */
      /* without a city no answer can be the right one. «הרצליה סוקולוב 10» may begin with it. */
      if (!about.city && !/\S\s+\S+\s+\d/.test(typed)) memory.set(typed, null);
      if (!memory.has(typed)) {
        if (!asking.has(typed)) {
          const by = visit, job = inTurn(async () => { if (by === visit) await search(typed, about.full); }).finally(() => { if (asking.get(typed) === job) asking.delete(typed); });
          asking.set(typed, job);
        }
        await asking.get(typed);
      }
    } catch (e) { console.warn(e); }
    return known(typed) ?? null;
  }

  /* asked when a button was pressed before that was seen */
  const again = (p, button) => `${text(p)}. ${p.not ? `אפשר לתקן, או ללחוץ שוב על «${button}» ולשמור את המקום הזה.` : `אם זו הכתובת, לחץ שוב על «${button}».`}`;

  /* The line under the address of a window. It searches when the fields are left, never while they are typed in, and
     shows what was found. typedIn() is the address in the fields, and had one that has its place already.
     place() is for saving: {lat, lon}, both null when there is no place, or null when the window has to stay open,
     because what was found was not seen yet: nobody saves a place without having seen its address. must: this window saves
     nothing without a place, so it does not offer to. */
  function watch(inputs, typedIn, had = '', must = false) {
    const note = document.createElement('p'), typedNow = () => note.isConnected ? typedIn() : '';   /* a closed window has no fields */
    let shown = null, at = 0;
    note.className = 'df-found'; note.setAttribute('role', 'status'); note.hidden = !on();
    inputs.at(-1).closest('label').after(note);
    const tell = t => { note.textContent = t; };
    const skip = t => !t || t === had || !on();
    /* asked: the window already says that a part is missing, so only a place that was found is said */
    async function look(asked) {
      const t = typedNow();
      if (skip(t)) return null;
      if (t !== shown) tell('מחפש במפה…');
      const p = await find(t);
      if (typedNow() !== t || t === shown) return p;
      shown = t; at = performance.now();
      tell(p ? text(p) : asked ? '' : known(t) === null ? must ? 'הכתובת לא אותרה במפה.' : 'הכתובת לא אותרה במפה. אפשר לתקן אותה, או לשמור כך.' : on() ? must ? 'החיפוש במפה לא הצליח.' : 'החיפוש במפה לא הצליח. אפשר לשמור גם כך.' : '');
      return p;
    }
    async function place(button) {
      const t = typedNow(), seen = t === shown && performance.now() - at > SEEN, p = await look();
      /* the window was closed, or another address was typed, while Google was asked */
      if (!note.isConnected || typedNow() !== t) return null;
      if (!p || seen) return { lat: p?.lat ?? null, lon: p?.lon ?? null };
      at = -SEEN - 1;
      tell(again(p, button));
      return null;
    }
    for (const i of inputs) {
      i.addEventListener('input', () => { shown = null; tell(''); });
      /* a moment later it is known where the focus went. From the street to the city, or to another program, the address
         is not finished yet, and a window that was closed asks nothing. A part that is missing is asked about first. */
      i.addEventListener('focusout', () => setTimeout(() => {
        const t = typedNow();
        if (!inputs.includes(document.activeElement) && !skip(t) && /\d/.test(t) && ENGINE.address(t).city) look();
      }));
    }
    return { look, place };
  }

  /* ---- stops that were approved before their address had an answer ----
     The search goes on, and what it finds is written on the stop, when it is still at that address and has no place by
     then: the engine looks (placeStops, rule 23). A place that is not exactly what was typed is not saved unseen: it is
     offered by «חפש במפה». Nobody presses here, so without an answer it is asked again only a few times. */
  const AGAIN = [5, 20, 60], HANGS = 6e4;   /* seconds; and how long one search may be on its way */
  const late = new Map(), found = new Map();   /* stop id: {day, addr, is: 'ask' or 'fail'}; day: the places that wait to be written */
  let writing = Promise.resolve();
  const shown = () => { if (['day', 'home'].includes(route())) repaint(); };   /* the screens that say it */
  const pause = ms => new Promise(ok => { setTimeout(ok, ms); });
  /* the places of one day that came while others were being written go together */
  function write(day, at) {
    if (!found.has(day)) {
      const by = visit, group = { stops: [], sent: null };
      found.set(day, group);
      group.sent = writing = writing.then(async () => {
        found.delete(day);
        if (by !== visit) return false;
        const r = await ENGINE.run('placeStops', { day, stops: group.stops });
        if (r.ok && r.message) say(r.message);
        return r.ok;
      }).catch(e => { console.error(e); return false; });
    }
    found.get(day).stops.push(at);
    return found.get(day).sent;
  }
  async function follow(id, w) {
    const still = () => late.get(id) === w, over = () => { late.delete(id); shown(); };
    for (const rest of [...AGAIN, 0]) {
      let p = await LOCATE.find(w.addr);
      if (!p && LOCATE.known(w.addr) === undefined && going.has(clean(w.addr))) {
        await Promise.race([going.get(clean(w.addr)), pause(HANGS)]);
        p = LOCATE.known(w.addr);
      }
      if (!still()) return;
      if (p?.not || !p && LOCATE.known(w.addr) === null) return over();
      if (p && await write(w.day, { id, addr: w.addr, lat: p.lat, lon: p.lon })) { if (still()) over(); return; }
      if (!rest || !p && !on()) break;
      await pause(rest * 1000);
      if (!still()) return;
    }
    if (still()) { w.is = 'fail'; shown(); }
  }
  /* stops: [{id, day, addr}] */
  function later(stops) {
    if (!demo() && !GOOGLE.hasKey()) return;   /* a site without a map looks for nothing */
    for (const { id, day, addr } of stops) { const w = { day, addr, is: 'ask' }; late.set(id, w); follow(id, w); }
    if (stops.length) shown();
  }
  /* What a stop without a place says of it: 'ask' while it is looked for, 'fail' when there was no answer, or '' */
  const state = x => { const w = late.get(x?.id); return w && w.addr === x.addr && x.lat == null ? w.is : ''; };

  return { forget() { visit++; memory.clear(); asking.clear(); going.clear(); late.clear(); found.clear(); }, find, known, on, watch, text, again, later, state, SEEN };
})();
