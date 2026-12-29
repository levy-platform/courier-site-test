'use strict';
/* ---------- the times of a day by hand: the minutes of one drive, a start from any address, and «איך חושבו הזמנים» ----------
   Which typed minutes hold in an order (rule 37), the hours and the words of the window are the engine's: typedDrives, times, explain. */
const TIMES = (() => {
  const before = (order, id) => order[order.indexOf(id) - 1] ?? '';
  /* the drive to a stop, as this page shows it: what another device wrote over it is not written over (rule 46) */
  function seen(x) {
    const day = x.day, from = before(planOrder(day), x.id);
    return { minutes: x.driveMin ?? null, from, fromAddr: (from ? byId(from).addr : PLACE[planOf(day).start]?.addr) ?? '', addr: x.addr };
  }

  /* ---- the row in the panel of a stop ---- */
  /* An order that waits for approval may bring the stop from another place, and minutes belong to one road. */
  const otherRoad = x => before(dayOrder(x.day), x.id) !== before(planOrder(x.day), x.id);
  const driveHtml = x => `<dt><label for="s-drive">דקות נסיעה</label></dt><dd>${otherRoad(x) ? '<span class="hint">כדי להזין דקות נסיעה, קודם מחילים או מבטלים את הסדר החדש.</span>'
    : `<input class="inp" type="number" id="s-drive" min="0" max="600" step="1" placeholder="אוטומטי" value="${x.driveMin ?? ''}"> דק׳${x.driveMin == null ? '' : '<button type="button" class="lnk tm-auto" data-act="driveauto">אפס נסיעה לאוטומטי</button>'}`}</dd>`;
  let begun = null;   /* what the panel showed when the typing began */
  function bind() {
    const el = $('s-drive'), x = el && byId(U.stop);
    if (begun && begun.id !== x?.id) begun = null;
    if (!el) return;
    /* a repaint in the middle of typing brings the focus and the text back, and what was shown at first still counts */
    el.onfocus = () => { if (!typing.has(el)) begun = null; el.oninput(); };
    el.oninput = () => { begun ??= { id: x.id, was: seen(byId(x.id)) }; };
    el.onchange = () => {
      const text = el.value.trim(), was = begun?.was ?? seen(byId(x.id));
      begun = null;
      /* a number field that holds letters is empty, and says so only here */
      if (el.validity.badInput || text && !(Number.isInteger(+text) && +text >= 0 && +text <= 600)) { soon(); return say('הזן מספר דקות, בין 0 ל-600.'); }
      /* going back takes the field away in the middle of a paint, and saving paints too */
      queueMicrotask(() => save(x.id, text ? +text : null, was));
    };
  }
  async function save(id, minutes, was) {
    if (minutes === was.minutes) return soon();
    const day = byId(id)?.day, order = planOrder(day), calc = asksGoogle(day);
    const r = await act('setDrive', { id, minutes, was }, minutes == null ? 'דקות הנסיעה חזרו לאוטומטי' : 'דקות הנסיעה נשמרו' + (calc && /changed|never|old/.test(hoursAre(day, order).is) ? '. עכשיו כדאי לחשב זמנים.' : ''));
    if (!r.ok) soon();
  }
  ACT.driveauto = () => { const x = byId(U.stop); if (x) save(x.id, null, seen(x)); };

  /* ---- why there is no hour, and what to do about it. The app's words (arrival_guess.dart) ---- */
  function whyNone(x, order, T) {
    const c = byId(order[T.legs.findIndex(l => l.arr == null)]);
    if (!c) return '';
    const from = c.id === (order.find(id => !byId(id).done)) && !order.some(id => byId(id).done) ? PLACE[planOf(x.day).start] : null, own = c.id === x.id;
    if (TRAVEL.placed(c) && from && !TRAVEL.placed(from)) return from.addr
      ? 'כתובת היציאה לא אותרה במפה, אז שעת ההגעה לא ידועה. תקן אותה או בחר נקודת יציאה אחרת.'
      : `נקודת היציאה ידועה רק ${inApp()}, אז שעת ההגעה לא ידועה.` + (own ? ' אפשר להזין כמה דקות נסיעה לכאן.' : ` אפשר להזין כמה דקות נסיעה אל ${who(c)}.`);
    const pin = MAP.picks ? 'מקם את הנעץ ידנית ' : '';
    if (own) return TRAVEL.placed(x) ? 'הנקודה שלפני העצירה הזו לא אותרה במפה, אז שעת ההגעה לא ידועה. הזן את דקות הנסיעה בשדה «דקות נסיעה» של העצירה.'
      : `הכתובת לא אותרה במפה, אז שעת ההגעה לא ידועה. תקן את הכתובת${pin ? ', ' + pin : ' '}או הזן את דקות הנסיעה בשדה «דקות נסיעה» של העצירה.`;
    return TRAVEL.placed(c) ? `הנקודה שלפני ${who(c)} לא אותרה במפה, אז גם שעת ההגעה לכאן לא ידועה. הזן כמה דקות נסיעה אל ${who(c)}.`
      : `הכתובת של ${who(c)} לא אותרה במפה, אז גם שעת ההגעה לכאן לא ידועה. תקן אותה${pin ? ', ' + pin : ' '}או הזן כמה דקות נסיעה לשם.`;
  }

  /* ---- a start from any address ---- */
  const own = key => /^start-/.test(key);
  const OTHER = 'addr';
  const NOT_FOUND = 'הכתובת לא אותרה במפה, אז נקודת היציאה לא שונתה. בדוק רחוב, מספר ועיר.', SILENT = 'המפה לא ענתה, אולי בגלל קליטה חלשה. נקודת היציאה לא שונתה.';
  /* what the page showed of the start. Two addresses of one day have the same key, so the address goes with it. */
  const seenStart = p => ({ start: p.start, ...(own(p.start) ? { startAddr: PLACE[p.start]?.addr ?? '' } : {}) });
  const lostStart = p => { const s = PLACE[p.start]; return !!s?.addr && !TRAVEL.placed(s); };
  const startHint = p => lostStart(p) ? '<span class="hint tm-lost">כתובת היציאה לא אותרה במפה, אז שעות ההגעה לא ידועות. תקן אותה או בחר נקודת יציאה אחרת.</span>' : '';
  function startWindow(day) {
    const p = planOf(day), was = seenStart(p), had = own(p.start) ? was.startAddr : '', lost = lostStart(p);
    let at;
    FORMS.win('כתובת יציאה', `<label for="f-from">רחוב, מספר ועיר<input class="inp" id="f-from" value="${esc(had)}"${SUGGEST.attrs('full')} placeholder="למשל: אחוזה 100, רעננה" dir="auto"></label>`, 'שמור', async f => {
      const typed = $('f-from').value.trim(), no = text => { f.querySelector('.df-found').textContent = ''; return FORMS.wrong('f-from', text); };
      if (!typed) return no('חסרה כתובת. כתוב רחוב, מספר ועיר.');
      if (typed === had && !lost) return true;
      const site = ENGINE.address(typed).site, knew = LOCATE.known(typed);
      const spot = site ?? await at.place('שמור');
      if (!spot) return false;
      if (spot.lat == null) return no(LOCATE.known(typed) === null ? NOT_FOUND : SILENT);
      /* the map answered only now, after a try that it did not: its answer was not seen yet */
      if (!site && !knew) { f.querySelector('.df-found').textContent = LOCATE.again(LOCATE.known(typed), 'שמור'); return false; }
      return (await act('setPlan', { day, start: OTHER, addr: typed, lat: spot.lat, lon: spot.lon, was }, 'נקודת ההתחלה עודכנה')).ok;
    }, soon);   /* the list shows again where the day starts, also when nothing was saved */
    const inp = $('f-from');
    at = LOCATE.watch([inp], () => inp.value.trim(), lost ? '' : had, true);
    inp.select();
  }

  /* ---- «איך חושבו הזמנים», of a day or of one stop: the app's window, to read only ---- */
  let open = null;   /* {box, day, id, fromDay} */
  const howB = id => `<button type="button" class="lnk" data-act="how"${id ? ` data-id="${esc(id)}"` : ''}>איך חושבו הזמנים</button>`;
  /* each drive as the hours are counted from it, and whether Google said it */
  const legsOf = (day, order) => { const w = wayOf(day, order); return [...TRAVEL.legs(w.behind, minuteOf(day, leaveAt(day)), w.stopMin), ...TRAVEL.legs(w.points, w.at, w.stopMin)].map(l => ({ minutes: l.minutes, sure: l.sure, google: l.source === 'google' })); };
  function howHtml({ day, id, fromDay }) {
    const order = dayOrder(day), T = timesFor(day, order), E = ENGINE.explain(day, order, legsOf(day, order), id || null);
    const rough = new Map([...T.legs.map(l => [l.id, l.rough]), ...T.ends.map(e => [e.key, e.rough])]);
    const text = parts => (parts ?? []).map(p => typeof p === 'string' ? esc(p).replace(/\n/g, '<br>') : `<span${rough.get(p.of) ? ' class="est"' : ''}>${about(esc(p.at), rough.get(p.of))}</span>`).join('');
    const hand = on => on ? '<span class="chip tm-hand">ידני</span>' : '';
    const body = E.lines ? `<ol class="tm-l">${E.lines.map(l => `<li class="tm-${l.kind}${l.main ? ' main' : ''}${l.manual ? ' hand' : ''}"><span>${text(l.text)}</span>${hand(l.manual)}</li>`).join('')}</ol>`
      : `<p class="tm-c">${text(E.caption)}</p>${E.moved ? `<div class="wait">${ic('info', 16)}<span>${text(E.moved)}</span></div>` : ''}
        ${E.rows.length ? '' : '<div class="empty">אין עצירות מתוכננות ליום הזה.</div>'}
        ${E.rows.map((r, i) => `<button type="button" class="srow" data-how="${esc(r.id)}"><span class="sn">${i + 1}</span><span class="sm"><b>${esc(r.name)}</b><small>${text(r.text)}</small></span>${hand(r.manual)}</button>`).join('')}
        ${E.ends.map(e => `<div class="srow fix"><span class="sn ico">${ic(placeOf(e.key).ic, 15)}</span><span class="sm"><b>${text(e.text)}</b></span><span class="se"><b>${e.at ? text([e.at]) : '—'}</b></span></div>`).join('')}`;
    const marked = (body + text(E.fact)).includes('≈');
    const note = asksGoogle(day) ? `${marked ? 'שעה עם ≈ היא משוערת. ' : ''}זמני הנסיעה מ-Google מתעדכנים רק בלחיצה על «חשב זמנים».` : marked ? 'שעה עם ≈ היא משוערת, לפי מרחק בלבד ובלי פקקים.' : '';
    return `<h2>${esc(E.title)}</h2><p>${text(E.fact)}</p><h3>${esc(E.head)}</h3><div class="tm-b">${body}</div>${note ? `<p class="hint tm-n">${note}</p>` : ''}
      <div class="acts">${id && fromDay ? `<button type="button" class="btn" data-how="">${esc(E.back)}</button>` : ''}<button type="button" class="btn pri" data-x="1">סגור</button></div>`;
  }
  function draw() {
    const { box, day, id } = open, top = box.scrollTop;
    box.innerHTML = howHtml(open);
    box.setAttribute('aria-label', box.querySelector('h2').textContent);
    if (box.dataset.at === `${day}|${id}`) box.scrollTop = top; else box.scrollTop = 0;
    box.dataset.at = `${day}|${id}`;
  }
  function how(day, id) {
    const m = $('modal');
    opener ??= openedFrom();
    const box = document.createElement('div');
    box.className = 'dlg tm'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    open = { box, day, id, fromDay: !id };
    draw();
    m.replaceChildren(box); m.hidden = false;
    m.onclick = e => {
      const to = e.target.closest('[data-how]');
      if (e.target === m || e.target.closest('[data-x]')) { open = null; return closeModal(); }
      if (!to) return;
      const back = open.id;
      open.id = to.dataset.how; draw();
      ([...box.querySelectorAll('[data-how]')].find(b => b.dataset.how === back) ?? box.querySelector('[data-x]')).focus();
    };
    box.querySelector('[data-x]').focus({ preventScroll: true });
  }
  /* The data changed under the window: it says what is true now, and closes when its stop is not in the day any more. */
  function refresh() {
    if (!open?.box.isConnected || $('modal').hidden) { open = null; return; }
    if (open.id && (byId(open.id)?.day !== open.day || byId(open.id).done)) { if (!open.fromDay) { open = null; return closeModal(); } open.id = ''; }
    const at = document.activeElement?.dataset?.how, x = document.activeElement?.dataset?.x, inside = open.box.contains(document.activeElement);
    draw();
    if (inside) ([...open.box.querySelectorAll('[data-how]')].find(b => x === undefined && b.dataset.how === at) ?? open.box.querySelector('[data-x]')).focus();
  }
  ACT.how = b => how(U.day, b.dataset.id ?? '');

  return { OTHER, bind, driveHtml, howB, own, refresh, seenStart, startHint, startWindow, whyNone };
})();
