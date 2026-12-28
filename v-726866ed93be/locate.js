'use strict';
/* The place on the map of an address that was typed, from Google, with the site's own key.
   - Google answers an address it does not know with one that it does: «הרצל 1, חולון» came back in Tel Aviv, as an
     exact answer. So an answer counts only when it is in the city that was typed, by the comparison of the app
     (ENGINE.sameAddress). An hour computed from another city would be told to a customer (rule 23).
   - Google is asked little: once for an address, one at a time, and what it said is kept until the page is closed.
   - Nothing here ever fails: without a key or an answer there is no place, and saving goes on without one. */
const LOCATE = (() => {
  const WAIT = 6000, SEEN = 400;
  const STREET = ['street_address', 'premise', 'subpremise', 'route', 'intersection'];
  const memory = new Map(), asking = new Map(), going = new Map();   /* address: {lat, lon, found, not?}, or null when it is not on the map */
  let refused = false, last = Promise.resolve();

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
    const maps = await GOOGLE.load();
    if (!maps) return;
    const Geocoder = maps.Geocoder ?? (await maps.importLibrary('geocoding')).Geocoder;
    try {
      const { results } = await new Geocoder().geocode({
        address: /ישראל|israel/i.test(full) ? full : full + ', ישראל', region: 'IL',
        language: /[א-ת]/.test(full) ? 'he' : 'en',   /* the city comes back in the letters it is compared in */
      });
      memory.set(typed, pick(results, typed));
    } catch (e) {
      const why = `${e?.code} ${e?.message}`;
      if (why.includes('ZERO_RESULTS')) memory.set(typed, null);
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
          const job = last = last.then(() => search(typed, about.full)).catch(e => console.warn(e)).finally(() => asking.delete(typed));
          asking.set(typed, job);
        }
        await asking.get(typed);
      }
    } catch (e) { console.warn(e); }
    return known(typed) ?? null;
  }

  /* asked when a button was pressed before that was seen */
  const again = (p, button) => `${text(p)}. ${p.not ? `אפשר לתקן, או ללחוץ שוב על «${button}» ולשמור את המקום הזה.` : `אם זו הכתובת, לוחצים שוב על «${button}».`}`;

  /* The line under the address of a window. It searches when the fields are left, never while they are typed in, and
     shows what was found. typedIn() is the address in the fields, and had one that has its place already.
     place() is for saving: {lat, lon}, both null when there is no place, or null when the window has to stay open,
     because what was found was not seen yet: nobody saves a place without having seen its address. */
  function watch(inputs, typedIn, had = '') {
    const note = document.createElement('p'), typedNow = () => note.isConnected ? typedIn() : '';   /* a closed window has no fields */
    let shown = null, at = 0;
    note.className = 'df-found'; note.setAttribute('role', 'status'); note.hidden = !on();
    inputs.at(-1).closest('label').after(note);
    const tell = t => { note.textContent = t; };
    const skip = t => !t || t === had || !on();
    async function look() {
      const t = typedNow();
      if (skip(t)) return null;
      if (t !== shown) tell('מחפש במפה…');
      const p = await find(t);
      if (typedNow() !== t || t === shown) return p;
      shown = t; at = performance.now();
      tell(p ? text(p) : known(t) === null ? 'הכתובת לא אותרה במפה. אפשר לתקן אותה, או לשמור כך.' : on() ? 'החיפוש במפה לא הצליח. אפשר לשמור גם כך.' : '');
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

  return { forget: () => memory.clear(), find, known, on, watch, text, again, SEEN };
})();
