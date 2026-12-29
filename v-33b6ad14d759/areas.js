'use strict';
/* ---------- יום: סידור לפי אזורים (כלל 27) ----------
   The mover draws around stops on the map, one area after another, and the order goes area by area. Which stops an area takes and
   the order itself are the app's (ENGINE.circled, ENGINE.areas). The same can be done from the list, without drawing.
   The areas last for one sort and are not stored: U.areas[day] = {on, groups: [{ids, path}], restLast, move, pick}. */
const AREAS = (() => {
  const SKY = { lat: 32, lon: 34.8 }, FAR = { lat: 32.4, lon: 35 };   /* two places that say if the map stood still */
  const state = day => (U.areas ??= {})[day];
  const openOf = day => dayStops(day).filter(x => !x.done);
  const on = day => !!state(day)?.on && isPlan(day) && openOf(day).length > 1;
  /* A stop that was delivered, pinned or removed meanwhile, here or on the phone, leaves its area. An area that is left empty is gone. */
  function groups(day) {
    const st = state(day), free = ENGINE.circled(day, null, {}, []);
    return st.groups = st.groups.map(g => ({ ...g, ids: g.ids.filter(id => free.includes(id)) })).filter(g => g.ids.length);
  }
  const taken = day => groups(day).flatMap(g => g.ids);
  const picked = day => { const free = ENGINE.circled(day, null, {}, taken(day)), st = state(day); return st.pick = st.pick.filter(id => free.includes(id)); };
  /* The number of the area of a stop, from 0, in the order that waits. -1 for none. */
  const of = (day, id) => { const p = propOf(day); return p?.kind === 'areas' ? p.areas.groups.findIndex(g => g.ids.includes(id)) : -1; };

  const pickT = (n, next) => n ? `צור את אזור ${next} מ${n === 1 ? 'עצירה אחת' : `-${n} עצירות`}` : `צור את אזור ${next}`;
  function html(day) {
    const st = state(day), all = groups(day), pick = picked(day), open = openOf(day), next = all.length + 1;
    const rest = ENGINE.circled(day, null, {}, all.flatMap(g => g.ids)).map(byId), lost = open.filter(x => !x.pin && !TRAVEL.placed(x)).length;
    const row = (x, box) => `<${box ? 'label' : 'div'} class="df-row" data-id="${esc(x.id)}">${box ? `<input type="checkbox" data-pick="${esc(x.id)}"${pick.includes(x.id) ? ' checked' : ''}>` : ''}<span><b>${esc(who(x))}</b><small>${esc(x.addr)}</small></span></${box ? 'label' : 'div'}>`;
    return `<div class="dp-h"><div class="meta"><button type="button" class="lnk" data-act="areasout">${ic('chevR', 14)}כל העצירות של ${dshort(day)}</button></div>
        <div class="ttl"><h1>סידור לפי אזורים</h1></div><div class="sub">הסדר הולך אזור אחרי אזור, לפי הסדר שבו הקפת אותם.</div><div class="gap"></div></div>
      <div class="dp-b" id="dp-b">${all.map((g, i) => `<div class="dsec"><h3>אזור ${i + 1} · ${stopsT(g.ids.length)}</h3><div class="a-list">${g.ids.map(id => row(byId(id))).join('')}</div></div>`).join('')}
        ${!rest.length ? '' : `<div class="dsec"><h3>${all.length ? many(rest.length, 'עצירה אחת מחוץ לאזורים', 'עצירות מחוץ לאזורים') : 'הקף עצירות על המפה, או סמן אותן כאן'}</h3>
          <div class="a-list">${rest.map(x => row(x, true)).join('')}</div>
          <div class="a-more"><button type="button" class="btn sm" data-act="areaspick"${pick.length ? '' : ' disabled'}>${pickT(pick.length, next)}</button></div>
          ${!all.length ? '' : `<div class="a-more"><span id="a-rest">${rest.length === 1 ? 'מתי להגיע אליה?' : 'מתי להגיע אליהן?'}</span><div class="seg" role="group" aria-labelledby="a-rest">${[['', 'כשיעיל'], ['1', 'בסוף']].map(([v, t]) => `<button type="button" data-act="areasrest" data-v="${v}" aria-pressed="${!!v === st.restLast}">${t}</button>`).join('')}</div></div>`}</div>`}
        ${lost || open.some(x => x.pin) ? `<div class="dsec">${lost ? `<p class="hint">${many(lost, 'עצירה אחת בלי מיקום במפה תיכנס לסוף.', 'עצירות בלי מיקום במפה ייכנסו לסוף.')}</p>` : ''}${open.some(x => x.pin) ? '<p class="hint">עצירות שסומנו «ראשון» או «אחרון» נשארות במקומן.</p>' : ''}</div>` : ''}</div>
      <div class="dp-f"><button type="button" class="btn pri" data-act="areasok"${all.length ? '' : ' disabled'}>סדר לפי האזורים</button><button type="button" class="btn" data-act="areasundo"${all.length ? '' : ' disabled'}>בטל אזור אחרון</button><button type="button" class="btn" data-act="areasclear"${all.length ? '' : ' disabled'}>נקה הכול</button></div>`;
  }

  /* ---- on the map ---- */
  function paint(day) {
    const box = $('d-area');
    if (!box) return;
    if (!on(day)) {
      setHtml(box, isPlan(day) && openOf(day).length > 1 ? `<div class="a-top"><button type="button" class="btn" data-act="areas">סידור לפי אזורים</button></div>` : '');
      return;
    }
    const st = state(day), all = groups(day), left = ENGINE.circled(day, null, {}, all.flatMap(g => g.ids)).length;
    setHtml(box, `${st.move || !left ? '' : '<div class="a-pad"><svg aria-hidden="true"><polyline fill="none" stroke="var(--pri)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>'}
      <div class="a-top"><span class="a-say" role="status">${!left ? 'כל העצירות באזורים' : st.move ? 'הזז את המפה' : `הקף את העצירות של אזור ${all.length + 1}`}</span>${left ? `<button type="button" class="btn" data-act="areasmove">${st.move ? 'צייר אזור' : 'הזז מפה'}</button>` : ''}</div>`);
    const pad = box.querySelector('.a-pad');
    if (pad) draw(pad, day);
    pins(day);
  }
  /* also the stops that are ticked in the list and are in no area yet: where they are helps to choose the next one */
  function pins(day) {
    const all = groups(day), pick = picked(day), at = id => all.findIndex(g => g.ids.includes(id)), start = placeOf(planOf(day).start), ends = endsOf(day).map(k => PLACE[k]);
    MAP.draw($('map'), { stops: dayOrder(day).map(byId).map(x => ({ id: x.id, lon: x.lon, lat: x.lat, n: at(x.id) < 0 ? '' : at(x.id) + 1, on: at(x.id) >= 0 || pick.includes(x.id), name: who(x), state: x.done ? 'done' : 'plan' })),
      ends: [start, ...ends.filter(e => e !== start)], line: [], sel: null, shapes: all.flatMap(g => g.path ? [g.path] : []) }, { onKind: paintNote });
  }
  function draw(pad, day) {
    let line = null, still = null;
    const shown = pad.querySelector('polyline');
    /* a narrow window shows the page scaled down */
    const spot = e => { const r = pad.getBoundingClientRect(), k = r.width / pad.offsetWidth || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
    const stands = () => { const f = MAP.flat(); return f && [...f.to(SKY), ...f.to(FAR)]; };
    pad.onpointerdown = e => {
      if (e.button || !e.isPrimary) return;
      still = stands();
      if (!still) return say('המפה עוד נטענת. אפשר לסמן את העצירות ברשימה.');
      e.preventDefault();
      line = [spot(e)]; pad.setPointerCapture(e.pointerId);
    };
    pad.onpointermove = e => {
      if (!line) return;
      const p = spot(e), q = line.at(-1);
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3) return;
      line.push(p); shown.setAttribute('points', line.map(p => p.join()).join(' '));
    };
    pad.onpointercancel = () => { line = null; shown.removeAttribute('points'); };
    pad.onpointerup = () => {
      const path = line, now = stands();
      line = null; shown.removeAttribute('points');
      /* a press is not a circle */
      if (!path || path.length < 3) return;
      if (!now || now.some((v, i) => Math.abs(v - still[i]) > 1)) return say('המפה זזה בזמן שציירת. נסה שוב.');
      const f = MAP.flat(), pins = Object.fromEntries(openOf(day).filter(TRAVEL.placed).map(x => [x.id, f.to(x)]));
      const ids = ENGINE.circled(day, path, pins, taken(day));
      if (!ids.length) return say('אין בעיגול עצירה חדשה. נסה שוב.');
      add(day, ids, path.map(f.from));
    };
  }
  function add(day, ids, path) {
    const st = state(day);
    st.groups = [...st.groups, { ids, path }];
    st.pick = [];
    paintDay();
  }
  addEventListener('change', e => {
    const id = e.target.dataset?.pick, day = U.day;
    if (!id || !on(day)) return;
    const st = state(day), b = document.querySelector('[data-act=areaspick]');
    st.pick = e.target.checked ? [...st.pick, id] : st.pick.filter(i => i !== id);
    b.disabled = !st.pick.length; b.textContent = pickT(st.pick.length, st.groups.length + 1);
    pins(day);
  });

  const enter = (day, from) => {
    const open = document.querySelector('.dayp.big #bigmap'); if (open) ACT.bigmap(open); // on a phone the map stands above the list here, and not instead of it
    (U.areas ??= {})[day] = { groups: [], restLast: false, pick: [], ...from, on: true, move: false }; U.stop = null; U.dtab = 'stops'; };
  ACT.areas = () => {
    const no = unsorted(U.day);
    if (no) return say(no);
    enter(U.day); repainted('[data-act=areasout]');
  };
  ACT.areasback = () => { const p = propOf(U.day); if (p?.areas) { enter(U.day, p.areas); repainted('[data-act=areasok]'); } };
  const leave = day => { delete U.areas[day]; repainted('[data-act=areas]'); };
  ACT.areasout = () => {
    const day = U.day;
    /* the areas of an order that waits are still with it */
    if (!groups(day).length || JSON.stringify(propOf(day)?.areas?.groups) === JSON.stringify(groups(day))) return leave(day);
    ask('לצאת בלי לסדר?', 'האזורים שסימנת יימחקו.', [['צא בלי לסדר', '', () => leave(day)], ['המשך לסמן', '']]);
    stayFirst();
  };
  ACT.areasmove = () => { state(U.day).move = !state(U.day).move; repainted('[data-act=areasmove]'); };
  ACT.areasrest = b => { state(U.day).restLast = !!b.dataset.v; const v = b.dataset.v; repainted(`[data-act=areasrest][data-v="${v}"]`); };
  ACT.areaspick = () => { const day = U.day, ids = picked(day); if (ids.length) { add(day, ids, null); repainted('[data-pick]', '[data-act=areasok]'); } };
  ACT.areasundo = () => { const st = state(U.day); st.groups = st.groups.slice(0, -1); repainted('[data-act=areasundo]', '[data-pick]'); };
  ACT.areasclear = () => { state(U.day).groups = []; repainted('[data-pick]'); };
  ACT.areasok = () => {
    const day = U.day, all = groups(day), st = state(day), no = unsorted(day);
    if (no) return say(no);
    if (!all.length) return paintDay();
    const order = ENGINE.areas(day, all.map(g => g.ids), st.restLast);
    if (order.join() === planOrder(day).join() && !waitsOf(day).length) return say('סדר העצירות לא משתנה.');
    U.props[day] = { order, kind: 'areas', by: sortedBy(day), was: planOrder(day), areas: { groups: all, restLast: st.restLast } };
    delete U.areas[day];
    repainted('[data-act=propok]');
  };
  return { on, html, paint, of };
})();
