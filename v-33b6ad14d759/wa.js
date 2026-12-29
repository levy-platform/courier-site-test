'use strict';
/* ---------- WhatsApp: the drafts of an open stop, and a plain chat ----------
   The texts, the hours and the reasons are the engine's (ENGINE.waDraft). The site never sends and never opens anything by
   itself: the mover presses a real link, and sends in WhatsApp (rule 2). Nobody is asked whether it was sent.
     WA.section(x)   «הודעות ללקוח» in the card of an open stop
     WA.chat(x)      a small link to a plain chat, for a stop that is over
   ACT.wamsg (data-id, data-kind: evening · leave) opens the window of a draft. */
const WA = (() => {
  const NAME = { evening: 'הודעת ערב', leave: 'הודעת יציאה' }, UPDATE = { evening: 'עדכון הודעת ערב · הטווח השתנה', leave: 'עדכון הודעה · השעה השתנתה' };
  const OUT = 'target="_blank" rel="noopener noreferrer" draggable="false"';

  /* ---- the draft by the hours that are on the screen now ---- */
  function look(id, kind) {
    const x = byId(id);
    if (!x) return { d: { ok: false, message: 'העצירה כבר לא במסלול.' } };
    const day = x.day, order = dayOrder(day), T = timesFor(day, order), leg = T.legs[order.indexOf(id)];
    let d = ENGINE.waDraft(id, kind, order, minutesOf(day, order));
    if (d.locked) d = { ok: true, kinds: d.kinds ?? ['evening', 'chat'], why: d.message, fix: 'lock' };
    const rough = !!d.ok && !d.why && (!d.sure || !!leg?.rough);
    /* what is better done before the customer is told an hour. Google that was asked and did not answer holds nothing back. */
    const hold = !d.ok || d.why ? '' : propOf(day) ? 'prop' : rough && asksGoogle(day) && /^(never|changed|order|old)$/.test(T.are.is) ? 'time' : '';
    return { x, day, d, T, order, are: T.are, arr: d.arr ?? leg?.arr ?? null, rough, hold };
  }
  /* why the hour is not a measured one */
  const roughT = ({ are: { is, at } }) => is === 'changed' ? 'המסלול השתנה מאז החישוב, והשעה לא מעודכנת.' : is === 'order' ? 'הסדר הזה עוד לא חושב, והשעה משוערת.' : is === 'old' ? `הזמנים חושבו ב-${whenT(at)}, והפקקים אולי השתנו.`
    : is === 'part' ? 'Google לא החזיר את כל הזמנים, והשעה נשארה משוערת.' : 'השעה משוערת לפי מרחק בלבד, בלי פקקים.';

  /* ---- what is missing, and the buttons that help. attr: how a button says what it does, here and in the window ---- */
  const depOf = l => planOf(l.day).dep, depSet = l => planOf(l.day).depSet !== false;
  const depPassed = l => leavesToday(l.day) && toMin(depOf(l)) < nowMin();
  /* where the doubt began, and it may be a stop before this one. Without a word of the engine: the first that nobody located */
  function doubt(l) {
    const order = dayOrder(l.day).map(byId);
    return byId(l.d.fixStop) ?? order.slice(0, order.indexOf(l.x) + 1).find(o => !o.done && !TRAVEL.placed(o));
  }
  /* An address that is still looked for, that had no answer, or that nobody looks for on a site without a map is not a wrong one. */
  function seekOf(l) {
    const at = l.d.fix === 'place' ? doubt(l) : null;
    return !at || !at.addr.trim() || TRAVEL.placed(at) ? null : { at, is: GOOGLE.without() ? 'later' : LOCATE.state(at) };
  }
  function seekT(l) {
    if (!l.d.fix && GOOGLE.without() && /לא אותרה/.test(l.d.why)) return 'לנקודה שלפני העצירה הזו עוד אין מיקום על המפה, אז שעת ההגעה לא ידועה. ' + LATER();
    const { at, is } = seekOf(l) ?? {}, of = at === l.x ? '' : ' של ' + who(at ?? l.x);
    return is === 'ask' ? `הכתובת${of} עדיין בחיפוש במפה. כשהיא תימצא, שעת ההגעה וההודעה יופיעו כאן.`
      : is === 'fail' ? `החיפוש במפה${of && ' של הכתובת' + of} לא הצליח, אז שעת ההגעה לא ידועה. ${of ? 'אפשר לתקן אותה.' : 'אפשר לנסות שוב, או לתקן את הכתובת.'}`
      : is === 'later' ? `${of ? 'לעצירה' + of : 'לעצירה הזו'} עוד אין מיקום על המפה, אז שעת ההגעה לא ידועה. ${LATER()}` : '';
  }
  /* an hour that nobody knows: the words of the times (times.js), which also say where the minutes of a drive are typed */
  const noHourT = l => l.arr === null && (l.d.fix === 'place' || !l.d.fix && /לא ידועה/.test(l.d.why)) ? TIMES.whyNone(l.x, l.order, l.T) : '';
  const whyT = l => l.d.fix !== 'dep' || depSet(l) ? seekT(l) || noHourT(l) || l.d.why : depPassed(l) ? `שעת היציאה עוד לא נקבעה, והשעה ${depOf(l)} כבר עברה.` : `שעת היציאה עוד לא נקבעה. ברירת המחדל היא ${depOf(l)}.`;
  function fixes(l) {
    const { x, day, d: { fix } } = l, live = planOf(day).state === 'live';
    if (fix === 'phone') return [['editstop', x.phone.trim() ? 'תקן טלפון' : 'הוסף טלפון', x.id]];
    if (fix === 'addr') { const at = byId(l.d.fixStop) ?? x; return [['editaddr', 'הוסף כתובת' + (at === x ? '' : ' של ' + who(at)), at.id]]; }
    if (fix === 'dep') return [['wadep', depPassed(l) ? 'צא עכשיו' : 'אשר יציאה ב-' + depOf(l), x.id], ['watimes', 'יציאה וזמנים', '']];
    if (fix === 'lock') return [['money', 'פתיחת הסכומים', '']];
    if (fix === 'passed') return live ? [] : [['watimes', 'שנה שעת יציאה', '']];
    if (fix !== 'place') return [];
    const bad = doubt(l);
    if (!bad) return live ? [] : [['watimes', 'בחר נקודת יציאה', '']];
    const of = bad === x ? '' : ' של ' + who(bad), is = seekOf(l)?.is;
    if (is === 'ask' || is === 'later') return [];
    return [...(is === 'fail' && LOCATE.on() && bad === x ? [['findstop', 'חפש שוב במפה', bad.id]] : []), ['editaddr', 'תקן את הכתובת' + of, bad.id], ...(MAP.picks && ACT.placestop && bad.kind !== 'transfer' ? [['placestop', 'מקם על המפה', bad.id]] : [])];
  }
  const fixH = (l, attr) => fixes(l).map(([act, label, id], i) => `<button type="button" class="${i ? 'lnk' : 'btn sm'}" data-${attr}="${act}" data-id="${esc(id)}">${esc(label)}</button>`).join('');
  async function depart(id) {
    const l = look(id, 'evening');
    if (!l.x) return;
    await act('setPlan', { day: l.day, dep: depPassed(l) ? hm(nowMin()) : depOf(l), was: { dep: depSet(l) ? depOf(l) : '' } });
  }
  function toTimes() { U.stop = null; U.dtab = 'times'; paintDay(); $('p-dep')?.focus(); }
  ACT.wadep = b => depart(b.dataset.id);
  ACT.watimes = toTimes;

  /* ---- in the card of a stop ---- */
  /* «11:10 ל-13:10» after a word that is not «בין» */
  const span = t => String(t ?? '').replace(' ל-', ' עד ');
  const chatUrl = x => x.phone.trim() ? ENGINE.waChat(x.phone) : '';
  function section(x) {
    if (x.kind === 'transfer' && !x.phone.trim()) return '';
    const first = look(x.id, 'evening'), kinds = first.d.kinds ?? [], all = ['evening', 'leave'].filter(k => kinds.includes(k)).map(k => [k, k === 'evening' ? first : look(x.id, k)]);
    const url = chatUrl(x), [k, l] = all.find(([, l]) => l.d.ok && !l.d.why) ?? all[0] ?? [], open = all.filter(([, l]) => l.d.ok && !l.d.why);
    const chat = url ? `<a class="btn sm" href="${esc(url)}" ${OUT}>${ic('chat', 15)}צ׳אט רגיל</a>` : '';
    if (!l && !chat) return '';
    let body = '', text = '';
    if (l && (!l.d.ok || l.d.why)) body = `<p class="hint">${esc(l.d.ok ? whyT(l) : l.d.message)}</p>${l.d.ok ? `<div class="wa-b">${fixH(l, 'act')}</div>` : ''}`;
    else if (l) {
      if (l.d.moved) body += `<p class="msgw">${l.rough ? 'אולי השעה' : 'השעה'} השתנתה. הובטח ללקוח ${esc(span(l.d.told))}.</p>`;
      else if (l.d.told) body += `<p class="hint">הובטח ללקוח ${esc(span(l.d.told))}.</p>`;
      if (l.hold === 'prop') body += '<p class="msgw">השעות לפי הסדר החדש, שעוד לא הוחל.</p>';
      else if (l.rough) body += `<p class="msgw">השעות בהודעה משוערות.${asksGoogle(l.day) ? ' חשב זמנים לפני שמסתמכים עליהן.' : ''}</p>`;
      text = `<div class="msg">${esc(l.d.text)}</div>`;
      /* the other message may be closed for a reason of its own, such as an hour that passed */
      for (const [o, m] of all) if (m.d.why && o !== k && m.d.why !== l.d.why) body += `<p class="hint">${NAME[o]}: ${esc(whyT(m))}</p>`;
    }
    return `<div class="dsec wa"><h3>הודעות ללקוח</h3>${body}
      <div class="wa-b">${open.map(([k, l]) => `<button type="button" class="btn sm" data-act="wamsg" data-id="${esc(x.id)}" data-kind="${k}" data-k="${k}">${l.d.moved && k === 'evening' ? 'עדכון הודעת ערב' : NAME[k]}</button>`).join('')}${chat}</div>
      ${open.length ? '<p class="hint np">ההודעה נפתחת ב-WhatsApp, ושם לוחצים «שלח».</p>' : ''}${text}</div>`; // the buttons before the text: a long card would hide them under its bottom bar
  }
  function chat(x) {
    const url = x && chatUrl(x);
    return url ? `<a class="lnk" href="${esc(url)}" ${OUT}>${ic('chat', 14)}צ׳אט ב-WhatsApp</a>` : '';
  }

  /* ---- the window of one draft ----
     w: {id, kind, day, f, l: look(), seen: {window, addr, phone} that the text was written with, edited, hours, hourOld, olds: addresses it had}
     An edited text keeps the mover's words. The hours in it follow the arrival, and an hour that the mover wrote stays (wa_draft_composer.dart). */
  let w = null;
  const HOUR = /(?<!\d)\d{1,2}:\d{2}(?!\d)/g, hoursIn = t => String(t ?? '').match(HOUR) ?? [];
  const part = c => w.f.querySelector('.wa-' + c), ready = l => l.d.ok && !l.d.why;
  const hasOld = text => hoursIn(text).some(h => !w.hours.includes(h));
  function addrOld(text) {
    const now = w.seen?.addr ?? '';
    /* «הרצל 1» is written inside «הרצל 15», and the other way round */
    if (now && ![...w.olds].some(o => o !== now && o.includes(now))) text = text.replaceAll(now, '');
    return [...w.olds].some(o => o && o !== now && text.includes(o));
  }
  function moveHours(ta, now) {
    if (!now.length || now.join() === w.hours.join()) return;
    const to = new Map(w.hours.length === now.length ? w.hours.map((h, i) => [h, now[i]]) : []), at = ta.selectionEnd;
    w.hours = now;
    const text = ta.value.replace(HOUR, h => to.get(h) ?? h);
    if (text !== ta.value) { ta.value = text; ta.setSelectionRange(at, at); }
    w.hourOld = hasOld(text);
  }
  const differs = l => l.d.ok !== w.l.d.ok || (l.d.why ?? '') !== (w.l.d.why ?? '') || !!l.hold && l.hold !== w.l.hold
    || ready(l) && (l.d.window !== w.seen.window || l.x.addr !== w.seen.addr || l.d.phone !== w.seen.phone);

  /* Takes what is true now. pressed: the link was pressed, and was not opened because of it. */
  function take(l, pressed) {
    const ta = part('t'), was = w.seen;
    if (l.x && l.day !== w.day) l = { d: { ok: false, message: 'העצירה עברה ליום אחר.' } };
    w.l = l;
    if (ready(l)) {
      const now = w.seen = { window: l.d.window, addr: l.x.addr, phone: l.d.phone }, said = [];
      if (w.edited) {
        if (was && was.addr !== now.addr) w.olds.add(was.addr.trim());
        moveHours(ta, hoursIn(now.window));
      } else { if (ta.value !== l.d.text) ta.value = l.d.text; w.hours = hoursIn(now.window); }
      ta.dataset.was = l.d.text;
      if (was) {
        if (was.window !== now.window && !w.hourOld) said.push(`שעת ההגעה השתנתה: ${span(now.window)}.`);
        if (was.addr !== now.addr && !(w.edited && addrOld(ta.value))) said.push(`הכתובת השתנתה ל«${now.addr}».`);
        if (was.phone !== now.phone) said.push('מספר הטלפון השתנה.');
      }
      if (said.length || pressed) w.note = [...said, pressed ? 'WhatsApp עוד לא נפתח. בדוק את ההודעה ולחץ שוב.' : 'ההודעה עודכנה.'].join(' ');
    }
    paint();
  }

  const noteH = () => {
    const text = part('t').value, all = [];
    if (w.note) all.push(w.note);
    if (w.hourOld) all.push(`שעת ההגעה השתנתה: ${span(w.seen.window)}. בהודעה שערכת כתובה שעה אחרת.`);
    if (w.edited && addrOld(text)) all.push(`הכתובת השתנתה ל«${w.seen.addr}», ובהודעה שערכת כתובה הכתובת הקודמת.`);
    return ready(w.l) && all.length ? `${ic('info', 16)}<span>${all.map(esc).join('<br>')}</span>` : '';
  };
  const busy = l => asking?.day === l.day;
  function paint() {
    const { f, l, kind } = w, { d, x } = l, ok = ready(l), at = document.activeElement, mine = f.contains(at), title = ok && d.moved ? UPDATE[kind].replace('· ', l.rough ? '· אולי ' : '· ') : NAME[kind];
    const main = l.hold === 'prop' ? '<button type="button" class="btn pri" data-wa="propok">החל שינויים</button>'
      : l.hold === 'time' ? `<button type="button" class="btn pri" data-wa="retime"${busy(l) ? ' aria-disabled="true"' : ''}>${busy(l) ? 'מחשב זמנים…' : 'חשב זמנים'}</button>` : '';
    const why = l.hold === 'prop' ? 'השעה לפי הסדר החדש, שעוד לא הוחל. קודם מחילים אותו.' : l.hold === 'time' ? roughT(l) + ' כדאי לחשב לפני שהלקוח מקבל שעה.' : ok && l.rough ? roughT(l) : '';
    drawUnder(() => {
      f.setAttribute('aria-label', title); setHtml(f.querySelector('h2'), title);
      setHtml(part('w'), !x ? '' : `<b>${esc(who(x))}</b>${x.phone.trim() ? ` · ${phoneH(x.phone)}` : ''}${ok ? '<button type="button" class="lnk" data-wa="editstop">ערוך טלפון</button>' : ''}`);
      setHtml(part('h'), !ok ? '' : `<span><small>${kind === 'evening' ? 'טווח ההגעה' : 'שעת ההגעה'}</small><b>${esc(span(d.window))}</b></span>${d.told ? `<span><small>הובטח ללקוח</small><b${d.moved ? ' class="was"' : ''}>${esc(span(d.told))}</b></span>` : ''}`);
      setHtml(part('n'), noteH());
      setHtml(part('q'), ok ? '' : `<p>${esc(d.ok ? whyT(l) : d.message)}</p>${d.ok ? `<div class="wa-b">${fixH(l, 'wa')}</div>` : ''}`);
      setHtml(part('r'), !why ? '' : `<p class="msgw">${esc(why)}${!l.hold && l.are.is === 'part' ? ` <button type="button" class="lnk" data-wa="retime">${busy(l) ? 'מחשב זמנים…' : 'נסה שוב'}</button>` : ''}</p>`);
      part('m').hidden = !ok; part('n').hidden = !part('n')._html; part('h').hidden = !ok; part('q').hidden = ok; part('r').hidden = !why;
      f.querySelector('[data-wa=reset]').hidden = !w.edited;
      setHtml(f.querySelector('.acts'), `<button type="button" class="btn" data-x="1">${ok ? 'ביטול' : 'סגור'}</button>${ok ? `<a class="${main ? 'lnk' : 'btn pri'}" data-go ${OUT}>${main ? 'פתח בכל זאת' : 'אשר ופתח ב-WhatsApp'}</a>` : ''}${main}`);
      link();
    });
    /* the button that had the keyboard was replaced */
    if (mine && !f.contains(document.activeElement) && f.isConnected) (f.querySelector('.acts .pri') ?? f.querySelector('.wa-q button') ?? f.querySelector('.acts .btn')).focus({ preventScroll: true });
  }
  /* the address follows the text, so that «open in a new window» of the browser has it too */
  function link() {
    const a = w.f.querySelector('[data-go]');
    if (!a) return;
    const text = part('t').value.trim(), url = ENGINE.waLink(w.l.d.phone, text);
    if (url) a.href = url; else a.removeAttribute('href');
    if (text && !url) bad('לא ניתן לפתוח את WhatsApp. העתק את הטקסט או תקן את המספר.');
  }
  function bad(text) { const e = part('e'); e.textContent = text; e.hidden = !text; }

  function press(e, a) {
    if (w.gone) return e.preventDefault();
    const l = look(w.id, w.kind), ta = part('t');
    if (l.day !== w.day || differs(l)) { e.preventDefault(); return take(l, true); }
    take(l);   /* the greeting may be of another hour of the day by now */
    const text = ta.value.trim(), url = text && ENGINE.waLink(l.d.phone, text);
    if (!url) { e.preventDefault(); if (!text) { bad('ההודעה ריקה. כתוב מה לשלוח ללקוח.'); ta.focus(); } return; }
    a.href = url;
    w.gone = true;
    const told = { id: w.id, kind: w.kind, text, arr: l.arr }, name = who(l.x), mine = w;
    /* after the browser took the address: a link that is gone from the page may not open */
    setTimeout(() => { if (w === mine) { const up = mine.f.isConnected; drop(); if (up) closeModal(); } record(told, name); });
  }
  /* The hour that the customer was told is kept quietly. Only when it was not kept, it is said. */
  async function record(told, name) {
    const by = person, r = await act('waOpened', told);
    if (r.ok || person !== by || phase !== 'ok') return;
    const x = byId(told.id), open = x && !x.done && isPlan(x.day);   /* a stop that is over takes no hour, so there is nothing to try again */
    say(`השעה שכתובה בהודעה ל${/^[א-ת]/.test(name) ? '' : '-'}${name} לא נשמרה.${r.message && !/לא נשמר/.test(r.message) ? ' ' + r.message : ''}`, open ? againB(() => record(told, name)) : undefined);
  }

  function open(id, kind) {
    const x = byId(id), l = look(id, kind);
    if (!x) return say(l.d.message);
    if (l.d.fix === 'lock') return LOCK.ask(() => open(id, kind));
    form(NAME[kind], `<p class="wa-w"></p><div class="wa-h"></div><div class="wa-n wait" role="status"></div><div class="wa-q"></div>
      <div class="wa-m"><label for="wa-t">טיוטת ההודעה</label><textarea class="inp wa-t" id="wa-t" rows="4" dir="auto"></textarea><p class="hint wa-e" role="alert" hidden></p>
        <div class="wa-l"><button type="button" class="lnk" data-wa="copy">${ic('copy', 14)}העתק טקסט</button><button type="button" class="lnk" data-wa="reset" hidden>איפוס הנוסח</button></div></div>
      <div class="wa-r"></div>`, '', () => false);
    const m = $('modal'), f = m.firstElementChild, mine = w = { id, kind, day: x.day, f, l, seen: null, edited: false, hours: [], hourOld: false, olds: new Set(), note: '', gone: false, aside: false, click: m.onclick, opener };
    f.classList.add('wa-dlg'); f.noValidate = true;
    f.onsubmit = e => e.preventDefault();
    f.oninput = () => {
      const text = part('t').value;
      w.edited = text !== w.l.d.text; w.hourOld = w.hourOld && w.edited && hasOld(text);
      if (!w.edited) w.olds.clear();
      bad(''); paint();
    };
    f.onclick = e => {
      const b = e.target.closest('[data-wa]'), a = e.target.closest('[data-go]');
      if (a) press(e, a); else if (b && b.getAttribute('aria-disabled') !== 'true') DO[b.dataset.wa](b);
    };
    f.oncontextmenu = e => { if (e.target.closest('[data-go]')) e.preventDefault(); };   /* its menu would open the draft past the last check, and the hour would not be kept */
    f.onauxclick = e => { const a = e.button === 1 && e.target.closest('[data-go]'); if (a) press(e, a); };   /* the middle button opens it too */
    take(l);
    const ta = part('t');
    /* on a phone the keyboard would cover the draft, which is mostly read and sent. A tap on it writes */
    if (ready(l) && PHONE.matches) (f.querySelector('.acts .pri') ?? f.querySelector('.acts .btn')).focus();
    else if (ready(l)) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } else (f.querySelector('.wa-q button') ?? f.querySelector('.acts .btn')).focus();
    /* the day was drawn again: another device, a calculation or a correction from here changed something */
    const day = new MutationObserver(l => { if (w === mine && !w.gone && l.some(c => !c.target.closest?.('#map'))) take(look(id, kind)); });
    day.observe($('view'), { childList: true, subtree: true });
    /* It closed. When a window that this one opened took its place, this one comes back, after that one has tidied up. */
    const shut = new MutationObserver(() => {
      if (w !== mine || !m.hidden) return;
      if (!w.aside) return drop();
      setTimeout(() => { if (w === mine && m.hidden) { if (phase === 'ok') back(); else drop(); } });
    });
    shut.observe(m, { attributes: true, attributeFilter: ['hidden'] });
    mine.off = () => { day.disconnect(); shut.disconnect(); };
  }
  function drop() { w?.off(); w = null; }
  function back() {
    const m = $('modal');
    w.aside = false;
    m.replaceChildren(w.f); m.onclick = w.click; m.hidden = false; opener = w.opener;
    take(look(w.id, w.kind));
    (w.f.querySelector('.wa-q button:not([hidden])') ?? w.f.querySelector('.acts .pri') ?? w.f.querySelector('.acts .btn')).focus();
  }
  /* Another window over this one, now or after an answer of the engine. */
  async function over(run) {
    const mine = w;
    w.aside = true;
    try { await run(); } finally { if (w === mine && mine.f.isConnected) mine.aside = false; }
  }
  const DO = {
    editstop: b => over(() => { ACT.editstop({ dataset: { id: b.dataset.id || w.id } }); $('f-phone')?.focus(); }),
    editaddr: b => over(() => ACT.editaddr({ dataset: { id: b.dataset.id } })),
    findstop: () => { if (typedIn(w.f)) return leaveWindow(() => ACT.findstop()); closeModal(); ACT.findstop(); },
    placestop: b => over(() => ACT.placestop({ dataset: { id: b.dataset.id } })),
    money: () => LOCK.ask(),
    wadep: () => over(() => depart(w.id)),
    propok: () => over(() => ACT.propok()),
    retime: () => { if (U.day === w.day) calcTimes(); },
    watimes: () => { if (typedIn(w.f)) return leaveWindow(toTimes); closeModal(); toTimes(); },
    reset: () => { part('t').value = w.l.d.text; Object.assign(w, { edited: false, hourOld: false, note: '', hours: hoursIn(w.seen.window) }); w.olds.clear(); bad(''); paint(); part('t').focus(); },
    async copy() {
      const ta = part('t');
      try { await navigator.clipboard.writeText(ta.value.trim()); say('הטקסט הועתק ללוח.'); } catch { ta.focus(); ta.select(); say('ההעתקה לא הצליחה. הטקסט מסומן, ' + (PHONE.matches ? 'ולחיצה ארוכה עליו מעתיקה אותו.' : 'אפשר להעתיק עם Ctrl+C.')); }
    },
  };
  ACT.wamsg = b => open(b.dataset.id || U.stop, b.dataset.kind || 'evening');

  return { section, chat };
})();
