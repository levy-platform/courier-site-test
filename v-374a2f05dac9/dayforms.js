'use strict';
/* ---------- the windows of a day: add a stop, change its address, put it on the map, move it, copy it, remove it ----------
   Each window only collects and checks what was typed. The change itself is a command of the engine. */

/* Sends a command. When the engine asks something first, shows its question and sends the command again with the
   answer. A window that was open waits under the question, and comes back when nothing was done. */
async function askThen(name, args, doneText) {
  const r = await act(name, args, doneText, false);
  if (r.ok || !r.ask) return r;
  const m = $('modal'), under = m.hidden ? null : m.firstElementChild, onclick = m.onclick;
  const key = await new Promise(done => ask(r.ask.title, r.ask.text,
    [...r.ask.options.map(o => [o.label, o.note, () => done(o.key)]), ['ביטול', '', () => done(null)]]));
  const end = key === null ? { ok: false } : await askThen(name, { ...args, answer: key }, doneText);
  if (!end.ok && under && m.hidden) { m.replaceChildren(under); m.onclick = onclick; m.hidden = false; under.querySelector('.btn.pri').focus(); }
  return end;
}

const FORMS = (() => {
  /* The three showrooms a warehouse transfer can go to. Fixed (rule 5); the points are those of the app's company.dart. */
  const ROOM = {
    furn: { addr: 'יוחנן הסנדלר 1, הרצליה', lat: 32.1624, lon: 34.8074 },
    basic: { addr: 'הפלך 3, תל אביב', lat: 32.050612, lon: 34.765657 },
    cont: { addr: 'שלבים 14, תל אביב', lat: 32.050873, lon: 34.765087 },
  };
  const located = x => !!x && x.lat != null && x.lon != null;
  const val = id => $(id).value.trim();

  /* ---- a window whose button waits for the engine. send() answers true when the window is done ---- */
  function win(title, body, okLabel, send, closed) {
    const m = $('modal'), from = document.activeElement?.closest?.('[data-act]'), act = from?.dataset.act, id = from?.dataset.id;
    let busy = false, over = false;
    /* The screen behind was repainted, so the button that opened the window is another element by now */
    const check = () => {
      if (over || busy || !m.hidden) return;
      over = true; seen.disconnect(); closed?.();
      if (document.activeElement && document.activeElement !== document.body) return;
      const same = act && [...document.querySelectorAll(`[data-act="${act}"]`)].find(b => b.dataset.id === id);
      (same || $('view')).focus({ preventScroll: true });
    };
    const seen = new MutationObserver(check);
    form(title, body, okLabel, f => {
      if (!busy) {
        const b = f.querySelector('.btn.pri');
        busy = true;
        const coming = send(f); // what it says about a field is said before the window is held
        b.disabled = true;
        const free = holdForm(f);
        coming.then(done => { if (done && (m.firstElementChild === f || waiting === f || LOCK.keeps(f))) closeModal(); }).finally(() => {
          busy = b.disabled = false; free(); check();
          if (f.isConnected && document.activeElement === document.body) b.focus();
        });
      }
      return false;
    });
    seen.observe(m, { attributes: true, attributeFilter: ['hidden'] });
    return m.firstElementChild;
  }
  /* What is wrong is said at its field, until something is typed there */
  const wrong = (id, text) => {
    const el = $(id), at = el.closest('label');
    at.querySelector('.df-bad')?.remove();
    at.insertAdjacentHTML('beforeend', `<span class="hint df-bad" role="alert">${esc(text)}</span>`);
    el.addEventListener('input', () => at.querySelector('.df-bad')?.remove(), { once: true });
    el.focus();
    return false;
  };

  /* ---- what is typed ---- */
  const cities = () => [...new Set([...Object.values(CITY).map(c => c[2]), ...S.d.map(x => x.city).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'he'));
  /* the question is above the fields: a list of addresses opens under them */
  const addrFields = (street = '', city = '') => `<p class="df-ask" id="f-ask" role="alert" hidden></p>
    <label for="f-street">רחוב ומספר<input class="inp" id="f-street" value="${esc(street)}"${SUGGEST.attrs('street')} dir="auto"></label>
    <label for="f-city">עיר<input class="inp" id="f-city" value="${esc(city)}"${SUGGEST.attrs('city')} dir="auto"></label>`;
  /* the place of the typed address is searched before saving, and shown (locate.js) */
  const watchAddr = had => LOCATE.watch([$('f-street'), $('f-city')], typedAddr, had);
  const typedAddr = () => [val('f-street'), val('f-city')].filter(Boolean).join(', ');
  /* a city may be typed after the street: «הרצל 5, חולון» or «הרצל 5 חולון», and «קומה 2» is not a city */
  const cityInside = s => s.split(',').some(p => p.replace(/^.*?\d+[א-ת]?(?![א-ת\d])/, '').split(/[^א-תA-Za-z]+/)
    .some(w => w.length > 1 && !['דירה', 'קומה', 'קומת', 'קרקע', 'כניסה'].includes(w)) && (/\d/.test(p) || s.includes(',')));
  function gap() {
    const street = val('f-street'), city = val('f-city');
    if (!street) return ['f-street', 'בכתובת חסר רחוב'];
    const noNum = !/\d/.test(street), noCity = !city && !cityInside(street);
    return noNum && noCity ? ['f-street', 'בכתובת חסרים מספר בית ועיר'] : noNum ? ['f-street', 'בכתובת חסר מספר בית'] : noCity ? ['f-city', 'בכתובת חסרה עיר'] : null;
  }
  /* An address with a part missing is asked about once, and never blocks (rule 34). True: go on. */
  function addrOk(f, okLabel, anyway, at) {
    const addr = typedAddr(), b = f.querySelector('.btn.pri'), q = $('f-ask');
    if (!addr) return wrong('f-street', 'חסרה כתובת. הזן רחוב, מספר ועיר כדי שנוכל לנווט.');
    const g = gap();
    if (!g || f.dataset.asked === addr) return true;
    f.dataset.asked = addr; q.textContent = g[1] + '. אפשר להשלים, או להמשיך כך.'; q.hidden = false; b.textContent = anyway;
    $('f-street').oninput = $('f-city').oninput = () => { q.hidden = true; b.textContent = okLabel; };
    at.look(true);
    $(g[0]).focus();
    q.scrollIntoView({ block: 'nearest' });
    return false;
  }
  /* The app's own test (selectPrimaryPhone): the whole number, with or without +972. '' is no phone, null is a part of one. */
  function phoneOf(text) {
    if (/^(?:(?:אין|ללא)(?: טלפון)?|[-–—])?$/.test(text)) return '';
    const all = text.match(/(?<!\d)(?:(?:\+|00)?972[\s\-–—.()]{0,3}(?:0[\s\-–—.()]{0,3})?|0[\s\-–—.()]{0,3})(?:[57](?:[\s\-–—.()]{0,3}\d){8}|[2-489](?:[\s\-–—.()]{0,3}\d){7})(?!\d)/g);
    if (!all) return null;
    const nums = all.map(n => '0' + n.replace(/\D/g, '').replace(/^00/, '').replace(/^972/, '').replace(/^0/, ''));
    return nums.find(n => n.startsWith('05')) ?? nums[0];
  }
  const PHONE_BAD = 'מספר הטלפון לא מלא או לא תקין. כתוב את כל הספרות, או השאר ריק אם אין.';
  /* null: not one clear sum. «300 400» are two. */
  const feeOf = text => { if (/\d[\s₪]+\d/.test(text)) return null; const t = text.replace(/[₪\s]/g, ''); return !t ? 0 : /^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(t) ? +t.replace(/,/g, '') : null; };
  const roomOpts = cur => (cur ? '' : '<option value="">בחירת תצוגה</option>') + Object.entries(ROOM).map(([k, r]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${CO[k]} · ${r.addr}</option>`).join('');

  /* ---- the details of a certificate: the same ones, in the same order, as in its approval (certs.js) ----
     x: the stop that is edited, or null. The type is one of the four, and a transfer has a showroom in place of a customer.
     A loading depot and a free stop have no certificate, so no type. The sum of a delivery that was made is in the tables. */
  const KINDS = Object.keys(KIND);
  const roomOf = x => x?.kind === 'transfer' ? x.room ?? KEYS.find(k => ROOM[k].addr === x.addr) ?? '' : '';
  const BAD_FEE = 'הסכום לא ברור. כתוב מספר בשקלים, למשל 350.', NO_ROOM = 'בחר את תצוגת היעד.';
  const WHO = ['kind', 'name', 'phone', 'addr'], whoWas = x => Object.fromEntries(WHO.map(k => [k, x[k]]));
  function details(x) {
    const site = x?.kind === 'transfer' && !roomOf(x), was = site ? '' : x?.kind ?? 'delivery', cust = x && (was !== 'transfer');
    const fee = !x ? '' : LOCK.on() || x.done ? null : x.fee ? String(x.fee) : '';
    return `<div class="form">${site ? '' : `<label for="f-kind">סוג התעודה<select class="inp" id="f-kind">${KINDS.map(k => `<option value="${k}"${k === was ? ' selected' : ''}>${KIND[k]}</option>`).join('')}</select></label>`}
      <div class="form" id="f-tr"${was === 'transfer' ? '' : ' hidden'}><label for="f-room">לאיזו תצוגה<select class="inp" id="f-room">${roomOpts(roomOf(x))}</select></label></div>
      <div class="form" id="f-cust"${was === 'transfer' ? ' hidden' : ''}><label for="f-name">שם לקוח<input class="inp" id="f-name" value="${esc(cust ? x.name : '')}" autocomplete="off" dir="auto"></label>
      ${addrFields(cust ? x.street : '', cust ? x.city : '')}</div>
      ${fee === null ? x.done ? '' : '<p class="hint">הסכום נעול. כדי לשנות אותו לוחצים קודם על «הצגת סכומים».</p>' : `<label for="f-fee">סכום «התקבל»<input class="inp" id="f-fee" value="${esc(fee)}" inputmode="decimal" autocomplete="off" dir="ltr"><span class="hint">לא חובה. הסכום הסופי נרשם בטלפון, בסיום האספקה.</span></label>`}
      <div class="form" id="f-tel"${was === 'transfer' ? ' hidden' : ''}><label for="f-phone">טלפון ראשי<input class="inp" id="f-phone" value="${esc(cust ? x.phone : '')}" inputmode="tel" autocomplete="off" dir="ltr"></label></div>
      <label for="f-cert">מספר תעודה<input class="inp" id="f-cert" value="${esc(x?.cert ?? '')}" autocomplete="off" dir="auto"></label>
      <label for="f-note">הערות / כתב יד<textarea class="inp" id="f-note" rows="2" dir="auto">${esc(x ? LOCK.veil(x.note) : '')}</textarea></label></div>`;
  }
  /* What was typed for a customer waits while the type is a transfer. */
  function watchKind(f, okLabel) {
    const s = $('f-kind');
    if (s) s.onchange = () => {
      const tr = s.value === 'transfer';
      $('f-tr').hidden = !tr; $('f-cust').hidden = $('f-tel').hidden = tr;
      f.querySelector('.btn.pri').textContent = okLabel; $('f-ask').hidden = true; delete f.dataset.asked;
    };
  }
  /* The fee, or false after saying what is wrong with it. */
  function feeTyped() {
    const fee = feeOf(val('f-fee'));
    return fee === null ? wrong('f-fee', BAD_FEE) : fee > 999999 ? wrong('f-fee', 'הסכום גבוה מדי. אפשר עד 999,999 ₪.') : fee;
  }

  /* The number is on another stop of the day (rule 20). Without a digit, as «אין», it is no number, and one that is only
     written in another way is found by the engine. */
  function certOk(day, x) {
    const cert = val('f-cert'), twin = /[1-9]/.test(cert) && dayStops(day).find(o => o.cert === cert && o.id !== x?.id);
    return !twin || wrong('f-cert', `תעודה ${cert} כבר רשומה ביום הזה ${twin.name || twin.kind !== 'transfer' ? 'אצל ' + (twin.name || 'לקוח בלי שם') : twin.co ? 'בהעברה ל' + CO[twin.co] : 'בהעברה בין מחסנים'}. תקן את המספר.`);
  }

  /* what to say after an address was saved: without a place on the map there is no hour, and a pin can be put by hand */
  function sayPlace(id, ok, lost) {
    if (located(byId(id))) return ok;
    if (GOOGLE.without()) return `${ok} שעת ההגעה תופיע אחרי שפותחים את היום הזה בטלפון.`;
    say(lost, canPlace() ? { label: 'מקם על המפה', run: () => place(id) } : undefined);
  }

  ACT.addstop = () => {
    /* the window is one stop, also when it is sent again with something changed because no answer came */
    const day = U.day, one = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    let sent = false; // it may be in the day already, and only the answer was lost: then the engine says what is wrong
    const f = win('הוספת עצירה ל-' + dshort(day), details(null), 'הוסף עצירה', async f => {
      const kind = val('f-kind'), more = () => ({ kind, cert: val('f-cert'), note: val('f-note') });
      let args;
      if (kind === 'transfer') {
        const co = val('f-room');
        if (!co) return wrong('f-room', NO_ROOM);
        const fee = feeTyped();
        if (fee === false || !sent && !certOk(day)) return false;
        args = { day, name: '', phone: '', fee, ...more(), co, ...ROOM[co] };
      } else {
        const name = val('f-name'), phone = phoneOf(val('f-phone'));
        if (!name) return wrong('f-name', 'חסר שם לקוח.');
        const fee = feeTyped();
        if (fee === false) return false;
        if (phone === null) return wrong('f-phone', PHONE_BAD);
        if (!sent && !certOk(day)) return false;
        if (!addrOk(f, 'הוסף עצירה', 'הוסף בכל זאת', at)) return false;
        const addr = typedAddr(), spot = await at.place(f.querySelector('.btn.pri').textContent);
        if (!spot) return false;
        args = { day, name, addr, phone, fee, ...more(), ...spot };
      }
      const tab = U.dtab;
      U.dtab = 'stops'; sent = true;
      const r = await askThen('addStop', { ...args, form: one });
      if (!r.ok) { U.dtab = tab; return false; }
      const text = sayPlace(r.id, 'העצירה נוספה בסוף המסלול. הסדר של שאר העצירות לא השתנה.', 'העצירה נוספה בסוף המסלול, אבל הכתובת לא אותרה.');
      if (text) say(text, r.undo && { label: 'בטל', run: () => act('undo', { token: r.undo }) });
      return true;
    });
    const at = watchAddr();
    watchKind(f, 'הוסף עצירה');
    $('f-name').focus();
  };

  ACT.editaddr = b => {
    const x = byId(b?.dataset.id || U.stop);
    if (!x) return;
    const save = async patch => {
      const r = await askThen('setStop', { id: x.id, ...patch, was: whoWas(x) });
      if (!r.ok) return false;
      const text = sayPlace(x.id, 'הכתובת עודכנה. הסדר לא השתנה.', 'הכתובת עודכנה, אבל לא אותרה. שעת ההגעה לא ידועה.');
      if (text) say(text, r.undo && { label: 'בטל', run: () => act('undo', { token: r.undo }) });
      return true;
    };
    if (x.kind === 'transfer') {
      const cur = KEYS.find(k => ROOM[k].addr === x.addr);
      win('שינוי כתובת', `<label for="f-room">לאיזו תצוגה<select class="inp" id="f-room">${roomOpts(cur)}</select></label>`, 'שמור', async () => {
        const co = val('f-room');
        if (!co) return wrong('f-room', 'בחר את תצוגת היעד.');
        return co === cur || save({ ...ROOM[co], co });
      });
      return;
    }
    const had = [x.street, x.city].filter(Boolean).join(', ');
    win('שינוי כתובת', addrFields(x.street, x.city), 'שמור', async f => {
      /* the same address keeps its place: a pin that was put by hand is lost only with the address (rule 23) */
      if (typedAddr() === had) return true;
      if (!addrOk(f, 'שמור', 'שמור בכל זאת', at)) return false;
      const addr = typedAddr(), spot = await at.place(f.querySelector('.btn.pri').textContent);
      return !!spot && save({ addr, ...spot });
    });
    const at = watchAddr(had);
  };

  /* «ערוך פרטים» of the app's diary: every detail of the certificate, until the day is closed, also after the delivery.
     Only what was changed is sent, with what the page showed of it when the window opened. */
  ACT.editstop = b => {
    const x = byId(b?.dataset.id || U.stop);
    if (!x) return;
    if (planOf(x.day).state === 'closed') return say('היום הזה כבר סגור. תקן ב«טבלאות».');
    const was = { ...x, note: LOCK.veil(x.note) }, room = roomOf(x), had = [x.street, x.city].filter(Boolean).join(', '), hadTr = x.kind === 'transfer';
    const f = win('עריכת עצירה', details(x), 'שמור', async f => {
      const kind = $('f-kind') ? val('f-kind') : 'transfer', tr = !!$('f-kind') && kind === 'transfer', fresh = !tr && hadTr && !!$('f-kind'), patch = {};
      const put = (k, v) => { if (fresh || v !== was[k].trim()) patch[k] = v; };
      if ($('f-kind') && kind !== was.kind) patch.kind = kind;
      if (tr) {
        const co = val('f-room');
        if (!co) return wrong('f-room', NO_ROOM);
        if (co !== room) Object.assign(patch, { co, ...ROOM[co] });
      } else {
        put('name', val('f-name'));
        if (patch.name === '' && (fresh || was.name)) return wrong('f-name', 'חסר שם לקוח.');
      }
      if ($('f-fee')) {
        const fee = feeTyped();
        if (fee === false) return false;
        if (fee !== (was.fee || 0)) patch.fee = fee;
      }
      if (val('f-cert') !== was.cert.trim()) {
        if (!certOk(x.day, x)) return false;
        patch.cert = val('f-cert');
      }
      if (val('f-note') !== was.note.trim()) patch.note = val('f-note');
      if (!tr) {
        put('phone', val('f-phone'));
        if ('phone' in patch && (patch.phone = phoneOf(patch.phone)) === null) return wrong('f-phone', PHONE_BAD);
        /* the same address keeps its place: a pin that was put by hand is lost only with the address (rule 23) */
        if (fresh || typedAddr() !== had) {
          if (!addrOk(f, 'שמור', 'שמור בכל זאת', at)) return false;
          const addr = typedAddr(), spot = await at.place(f.querySelector('.btn.pri').textContent);
          if (!spot) return false;
          Object.assign(patch, { addr, ...spot });
        }
      }
      if (!Object.keys(patch).length) return true;
      /* the type, the customer and the place are one thing: another device may have changed any of them meanwhile */
      const seen = ['cert', 'note', 'fee'].filter(k => k in patch).concat(WHO.some(k => k in patch) ? WHO : []);
      const r = await askThen('setStop', { id: x.id, ...patch, was: Object.fromEntries(seen.map(k => [k, was[k]])) });
      if (!r.ok) return false;
      const text = 'addr' in patch ? sayPlace(x.id, 'הפרטים נשמרו. הסדר לא השתנה.', 'הפרטים נשמרו, אבל הכתובת לא אותרה. שעת ההגעה לא ידועה.') : 'הפרטים נשמרו';
      if (text) say(text, r.undo && { label: 'בטל', run: () => act('undo', { token: r.undo }) });
      return true;
    });
    const at = watchAddr(hadTr && room ? '' : had);
    watchKind(f, 'שמור');
  };

  ACT.delstop = b => {
    const x = byId(b?.dataset.id || U.stop);
    if (x) askThen('removeStop', { id: x.id }, 'העצירה הוסרה מ-' + dshort(x.day));
  };

  /* ---- the days of a window: any day from min to max that is not closed. DAYS is its place in the window ---- */
  const DAYS = '<div><div class="df-h"><b>לאיזה יום</b><span id="f-to" aria-live="polite"></span></div><div class="df-cal" id="f-cal"></div></div>';
  /* the first and the last day that the app offers for something of this day (OtherDays in pick_day.dart) */
  const appDays = day => [addDays(Math.min(day, TODAY), -60), addDays(Math.max(day, TODAY), 365)];
  function dayPicker(f, day, min = TODAY, first = 0, max = Infinity) {
    const free = d => d >= min && d <= max && d !== day && S.days[d]?.state !== 'closed';
    /* The app offers today and tomorrow and chooses none. A window that shows a chosen day starts at the next working
       day after the one that is left, and never at one that passed. */
    let to = first && free(first) ? first : Math.max(TODAY, addDays(day, 1));
    while (!free(to) || (to !== first && wdi(to) > 4)) to = addDays(to, 1);
    let m = monOf(to), loaded = 0;
    /* The month is read before its days are offered: a closed day must not look free. */
    async function load() {
      const asked = m, r = await ENGINE.ensure(m, m);
      if (!f.isConnected || asked !== m) return false;
      if (r.ok) { loaded = m; if (monOf(to) === m && !free(to)) to = monDays(m).find(d => d > to && free(d)) ?? monDays(m).find(d => (to < TODAY || d >= TODAY) && free(d)) ?? to; } else say(r.message || 'החודש לא נטען. אפשר לנסות שוב.');
      paint();
      return r.ok;
    }
    function paint(focus) {
      const ready = loaded === m, n = dayStops(to).length;
      $('f-to').textContent = dmid(to) + (n ? ' · ' + stopsT(n) : '');
      $('f-cal').innerHTML = `<div class="df-nav"><button type="button" class="ib" data-mon="-1" aria-label="החודש הקודם" ${m <= monOf(min) ? 'disabled' : ''}>${ic('chevR', 16)}</button><b>${mtitle(m)}</b><button type="button" class="ib" data-mon="1" aria-label="החודש הבא" ${m >= monOf(max) ? 'disabled' : ''}>${ic('chevL', 16)}</button></div>
        <div class="df-gr">${[...'אבגדהוש'].map(l => `<span>${l}</span>`).join('')}${'<i></i>'.repeat(wdi(m * 100 + 1))}${monDays(m).map(d => {
        const k = dayStops(d).length, shut = S.days[d]?.state === 'closed';
        return `<button type="button" data-d="${d}" aria-pressed="${d === to}" tabindex="${d === to ? 0 : -1}" aria-label="${dlong(d)}${k ? ', ' + stopsT(k) : ''}${shut ? ', סגור' : ''}"${ready && free(d) ? '' : ' disabled'}${d === TODAY ? ' class="td"' : ''}>${dayD(d)}${k ? '<em></em>' : ''}</button>`;
      }).join('')}</div>`;
      if (monOf(to) !== m) f.querySelector('[data-d]:not(:disabled)')?.setAttribute('tabindex', 0);
      if (focus) f.querySelector(focus)?.focus();
    }
    const turn = (n, focus) => { m = addMon(m, n); paint(focus); return load().then(() => { if (focus) f.querySelector(focus)?.focus(); }); };
    $('f-cal').onclick = e => {
      const b = e.target.closest('button');
      if (b?.dataset.mon) turn(+b.dataset.mon, `[data-mon="${b.dataset.mon}"]`);
      else if (b?.dataset.d) { to = +b.dataset.d; paint('[aria-pressed=true]'); }
    };
    $('f-cal').onkeydown = async e => {
      const d = +e.target.dataset.d, step = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
      if (!d) return;
      /* Enter on a day chooses it, and once more on the chosen day confirms the window */
      if (e.key === 'Enter' && d === to) { e.preventDefault(); return f.requestSubmit(); }
      if (!step) return;
      e.preventDefault();
      let next = addDays(d, step);
      for (let i = 0; i < 60 && next >= min && next <= max && !free(next); i++) next = addDays(next, Math.sign(step));
      if (next < min || next > max) return;
      if (monOf(next) !== m) await turn(step > 0 ? 1 : -1);
      if (monOf(next) !== m || loaded !== m) return;
      if (!free(next)) return;
      to = next; paint('[aria-pressed=true]');
    };
    paint();
    return {
      /* the chosen day, or 0 after saying why there is none */
      async chosen() {
        if (loaded !== m && !await load()) return 0;
        if (!free(to)) { say(`יום ${dshort(to)} סגור. בחר יום אחר.`); return 0; }
        return to;
      },
      /* the keyboard starts at first, or at the chosen day */
      start(first) {
        const at = () => f.querySelector(first || '[aria-pressed=true]')?.focus();
        at(); load().then(() => { if (!first) at(); });
      },
    };
  }

  /* ---- to another day: one stop or several. They move to any day from today on, and are copied to any day that the app
     offers. A stop that is over stays, and can only be copied ---- */
  let recount = null;
  function otherDay(b, copy) {
    const first = byId(b?.dataset.id || U.stop), day = first?.day ?? U.day;
    const can = copy ? pastOrder(day).map(byId) : planOf(day).order.map(byId).filter(x => x && !x.done && !x.fail);
    if (!can.length) return say(copy ? 'אין עצירות ביום הזה.' : 'אין ביום הזה עצירה שאפשר להעביר.');
    /* a finished one says so, because one that failed is copied the most */
    const over = x => x.fail ? 'נכשלה · ' : x.done ? 'נמסרה · ' : '';
    const rows = can.map(x => `<label class="df-row"><input type="checkbox" value="${esc(x.id)}"${x === first || can.length === 1 ? ' checked' : ''}><span><b>${esc(who(x))}</b><small>${over(x)}${esc(x.addr || 'חסרה כתובת')}</small></span></label>`).join('');
    const f = win(copy ? 'העתקה ליום אחר' : 'העברה ליום אחר', `<div${can.length === 1 ? ' hidden' : ''}><div class="df-h"><b>אילו עצירות</b><button type="button" class="lnk" id="f-all"></button></div><div class="df-list" role="group" aria-label="אילו עצירות">${rows}</div></div>
      ${DAYS}
      <p class="hint" id="f-hint"></p>`, copy ? 'העתק' : 'העבר', async () => {
      const ids = picked();
      if (!ids.length) { say('בחר לפחות עצירה אחת.'); return false; }
      const to = await days.chosen();
      if (!to) return false;
      if (!copy) return (await askThen('moveStops', { ids, to }, (ids.length === 1 ? 'העצירה עברה' : ids.length + ' עצירות עברו') + ' ל-' + dshort(to))).ok;
      const r = await askThen('copyStops', { ids, to });
      if (r.ok && r.message) say(r.message, { label: 'פתח את היום', run: () => go('day', { day: to, stop: null, dtab: 'stops' }) });
      return r.ok;
    }, () => { recount = null; });
    const boxes = () => [...f.querySelectorAll('.df-list input')], picked = () => boxes().filter(c => c.checked).map(c => c.value);
    const count = () => {
      const ids = picked(), n = ids.length;
      $('f-all').textContent = n === can.length ? 'נקה' : 'בחר הכול';
      $('f-hint').textContent = copy ? ENGINE.copyMeans(n ? ids : [can[0].id]) : n > 1 ? 'העצירות עוברות עם כל מה שנכתב עליהן, ונכנסות בסוף המסלול של היום החדש.' : 'העצירה עוברת עם כל מה שנכתב עליה, ונכנסת בסוף המסלול של היום החדש.';
    };
    f.querySelector('.df-list').onchange = count;
    $('f-all').onclick = () => { const on = !boxes().every(c => c.checked); boxes().forEach(c => { c.checked = on; }); count(); };

    const [from, last] = copy ? appDays(day) : [];
    const days = dayPicker(f, day, from, 0, last);
    count(); recount = count;
    /* the stop that was open may be far down the list; with one stop there is no list, only the days */
    days.start(can.length > 1 ? '.df-list input:checked' : '');
    f.querySelector('.df-row:has(:checked)').scrollIntoView({ block: 'nearest' });   /* the whole row, and not only its box */
  }
  ACT.moveday = b => otherDay(b, false);
  ACT.copyday = b => otherDay(b, true);

  /* ---- a place on the map, by hand (rule 23). The map moves under a pin that stays in the middle ----
     map.js gives this: MAP.picks, and draw(el, {about: {lat, lon, zoom}}, {onMove}) that calls onMove({lat, lon, near})
     with the middle of the map at the start and after every move. near: single houses are seen. */
  /* the drawn map is a picture. Over real addresses a point on it would be a guess. */
  const canPlace = () => !!MAP.picks && (MAP.kind() !== 'drawn' || S.env === 'demo');
  function place(id) {
    const x = byId(id);
    if (!x) return;
    if (!canPlace()) return say(GOOGLE.without() ? 'באתר אי אפשר למקם נעץ. ממקמים אותו באפליקציה, בטלפון.' : 'אי אפשר למקם נעץ באתר כרגע. אפשר לתקן את הכתובת, או למקם באפליקציה, בטלפון.');
    const near = S.d.find(o => o.day === x.day && o.id !== id && located(o)), city = Object.values(CITY).find(c => c[2] === x.city) ?? Object.values(CITY).find(c => x.addr.endsWith(' ' + c[2]));   /* «ויצמן 5 כפר סבא», without a comma */
    const about = located(x) ? { lat: x.lat, lon: x.lon, zoom: 17 } : city ? { lat: city[1], lon: city[0], zoom: 14 } : { ...(near || S.places.udim), zoom: 11 };
    let at = null;
    const f = win('מיקום על המפה', `<p class="df-sub"><b>${esc(who(x))}</b> · ${esc(x.addr || 'אין כתובת')}</p>
      <div class="df-map"><div id="f-map"></div><svg class="df-pin" width="40" height="44" viewBox="-20 -36 40 44" aria-hidden="true"><path d="${MAP_PIN}" fill="var(--pri)" stroke="#fff" stroke-width="2"/><circle cy="-19" r="4" fill="#fff"/></svg>
        <div class="mctl"><button type="button" data-z="1.4" aria-label="התקרב">${ic('plus', 17)}</button><button type="button" data-z="0.714" aria-label="התרחק">${ic('minus', 17)}</button></div></div>
      <p class="hint" id="f-hint" aria-live="polite"></p>`, 'אשר מיקום', async () => {
      if (!at?.near) return false;
      const r = 1e6, p = { lat: Math.round(at.lat * r) / r, lon: Math.round(at.lon * r) / r };
      return (await askThen('setStop', { id, ...p, was: { addr: x.addr, lat: x.lat, lon: x.lon } }, 'המיקום נשמר. הסדר לא השתנה.')).ok;
    }, () => { back.disconnect(); if (route() === 'day') repaint(); });   /* there is one map: the day's screen takes it back */
    f.classList.add('df-wide');
    const ok = f.querySelector('.btn.pri');
    const moved = p => {
      at = p; ok.setAttribute('aria-disabled', !p?.near);
      const text = p?.near ? 'הזז את המפה עד שהנעץ על הבית.' : 'התקרב והזז את המפה עד שהנעץ על הבית.';
      if ($('f-hint') && $('f-hint').textContent !== text) $('f-hint').textContent = text;
    };
    const draw = () => MAP.draw($('f-map'), { stops: [], ends: [], line: [], about: at ? { ...about, ...at } : about }, { onMove: moved });
    f.querySelector('.mctl').onclick = e => { const b = e.target.closest('button'); if (b) MAP.zoom(+b.dataset.z); };
    /* a change from another device repaints the day's screen, and it takes the map from this window */
    const back = new MutationObserver(l => { if ($('f-map') && l.some(c => !c.target.closest?.('#map'))) draw(); });
    back.observe($('view'), { childList: true, subtree: true });
    moved(null); draw(); f.querySelector('.mctl button').focus();
  }
  ACT.placestop = b => place(b?.dataset.id || U.stop);

  /* «חפש במפה»: the place of a stop that has an address and no place. Never by itself when a day is opened. */
  ACT.findstop = async b => {
    const x = byId(b?.dataset.id || U.stop);
    if (!x?.addr || located(x)) return;
    if (b) { b.disabled = true; b.textContent = 'מחפש…'; }
    const p = await LOCATE.find(x.addr), now = byId(x.id);
    if (b) { b.disabled = false; b.textContent = 'חפש במפה'; if (document.activeElement === document.body) b.focus(); }
    /* the mover went on to something else, or the phone changed the stop meanwhile */
    if (route() !== 'day' || U.stop !== x.id || !$('modal').hidden || !now || located(now) || now.addr !== x.addr) return;
    if (!p) return say(LOCATE.known(x.addr) === null ? 'הכתובת לא אותרה במפה. אפשר לתקן אותה, או למקם נעץ.' : 'החיפוש במפה לא הצליח. אפשר לנסות שוב בעוד רגע.',
      canPlace() ? { label: 'מקם על המפה', run: () => place(x.id) } : undefined);
    /* onlyMissing: a pin that the phone put, and this page did not hear of, stays (rule 23) */
    ask(p.not ? 'הכתובת המדויקת לא נמצאה' : 'הכתובת נמצאה במפה', p.not ? LOCATE.text(p) : p.found, [
      ['שמור את המיקום', '', () => askThen('setStop', { id: x.id, addr: x.addr, lat: p.lat, lon: p.lon, onlyMissing: true }, 'המיקום נשמר. הסדר לא השתנה.')],
      ['ביטול', '', null]]);
  };

  return { ROOM, DAYS, win, dayPicker, appDays, phoneOf, feeOf, cities, recount: () => recount?.() };   /* for the approval of certificates (certs.js), and the cities for suggest.js */
})();
