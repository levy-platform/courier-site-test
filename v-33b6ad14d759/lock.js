'use strict';
/* The lock on the sums: a password of its own, apart from the one of the sign-in. The engine keeps it (S.money), and while it
   is locked it gives the page `true` in place of every sum, which nis() in data.js draws as dots. Here are the window that asks
   for the password, the button in the top bar, the panel of a screen that is only sums, and what the page still held when it locked:
     LOCK.on()          the sums are hidden now
     LOCK.ask(then)     asks for the password, and then goes on with `then`. Only for what changes no money: opening a screen, a file
     LOCK.panel(text)   in place of a whole screen
     LOCK.hide(n)       for a sum that a screen kept by itself
     LOCK.veil(text)    a text of the engine without its sums, while they are locked
     LOCK.bare(text)    the same, always: for what the browser keeps
     LOCK.hold(back)    something typed in the sheet was not saved because of the lock: back() brings it back after the password
     LOCK.holds(), LOCK.keeps(form)   something typed, or this form, waits under the password
     LOCK.aside()       a question is about to take the place of the window: what puts the window back after it, or null
     LOCK.start(), LOCK.follow(), LOCK.forget()   main.js: the page is up, the data changed, another person */

Object.assign(IC, {
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><path d="M12 15v1.8"/>',
  unlock: '<rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 7.6-1.7"/><path d="M12 15v1.8"/>',
});

const LOCK = (() => {
  const BURST_MS = 700, TOUCH_MS = 4000, WATCH_MS = 1000, FAILED = 'הפעולה לא הצליחה. אפשר לנסות שוב בעוד רגע.';
  const on = () => !!S.money?.locked;
  const hide = n => on() && n ? true : n;
  const said = text => String(text ?? '').search(SUM) >= 0;
  const bare = text => String(text ?? '').replace(SUM, DOTS);
  /* what was typed around the dots, with the sums of the note instead of them. null: they are not the same note any more */
  const unveil = (text, was, real) => {
    const sums = String(real ?? '').match(new RegExp(SUM.source, SUM.flags.includes('g') ? SUM.flags : SUM.flags + 'g')) ?? [], n = text.split(DOTS).length - 1;
    if (!text.includes('•')) return text;
    return was === bare(real) && n === sums.length && !text.replaceAll(DOTS, '').includes('•') ? text.replaceAll(DOTS, () => sums.shift()) : null;
  };
  const veil = text => on() ? bare(text) : text;
  const minutes = () => many(S.money?.minutes ?? 10, 'דקה אחת', 'דקות');

  /* ---------- the window ----------
     win: {box, how, then, under, click, cell, busy}. how: 'open' asks for the password, 'first' chooses one, 'forgot' and 'change'
     choose another. under: the window that waits beneath, click: what a click there did. cell: brings back what was typed in the sheet. */
  let win = null, was = false;
  const up = () => win?.box.isConnected ? win : null;
  const first = () => S.money?.set === false;
  /* what was typed or unmarked, or a sum, in a window that is open */
  const edited = f => typedIn(f) || [...f.querySelectorAll('input[type=checkbox]')].some(c => c.checked !== c.defaultChecked);
  const sums = el => /₪/.test(el.textContent) || said(el.textContent) || [...el.querySelectorAll('textarea,input:not([type=password])')].some(i => said(i.value)) || !!el.querySelector('.cw,.pv,.cth') || [...el.querySelectorAll('input')].some(i => i.inputMode === 'decimal' && i.value.trim());
  const covers = w => !!w.cell || !!w.under && sums(w.under);
  const kept = () => win && (win.aside ? !$('modal').hidden : win.box.isConnected) ? win : null;

  const SAYS = {
    open: ['הסכומים נעולים', 'הסיסמה לסכומים פותחת את כולם יחד.', 'פתח את הסכומים'],
    first: ['בחירת סיסמה לסכומים', 'הסיסמה הזו תפתח את הסכומים באתר. היא נפרדת מסיסמת הכניסה, וכדאי לא לשמור אותה בדפדפן.', 'שמור ופתח'],
    forgot: ['סיסמה חדשה לסכומים', 'עם סיסמת הכניסה לאתר בוחרים סיסמה חדשה לסכומים. הקודמת מפסיקה לעבוד.', 'שמור ופתח'],
    change: ['החלפת הסיסמה לסכומים', 'הסיסמה הקודמת לסכומים מפסיקה לעבוד.', 'שמור'],
  };
  /* No names, and the kind that asks the browser to fill in nothing: the password of the sign-in is saved in many browsers,
     and filled in here it would open the way to a new password for whoever sits at the computer. */
  const field = (k, label, kind, hint = '') => `<label for="lk-${k}">${label}</label><div class="lk-p"><input class="inp" id="lk-${k}" type="password" autocomplete="${kind}" data-1p-ignore data-lpignore="true" data-bwignore dir="ltr" autocapitalize="none" spellcheck="false"${hint ? ` aria-describedby="lk-h-${k}"` : ''}><button type="button" class="lnk" data-show="${k}" aria-controls="lk-${k}" aria-pressed="false" aria-label="הצג סיסמה">הצג</button></div>${hint ? `<span class="hint" id="lk-h-${k}">${hint}</span>` : ''}`;

  function draw(w, how, message = '') {
    const [title, text, ok] = SAYS[how], held = covers(w);
    w.how = how;
    w.box.setAttribute('aria-label', title);
    w.box.innerHTML = `<form class="lk-f" autocomplete="off" novalidate><h2><span class="lk-i">${ic('lock', 18)}</span>${title}</h2>
      <p>${held && how === 'open' ? 'הסכומים ננעלו באמצע. מה שכתבת מחכה כאן, ויחזור אחרי הפתיחה.' : text}</p>
      ${how === 'open' ? field('p', 'הסיסמה לסכומים', 'off')
        : field('a', 'סיסמת הכניסה לאתר', 'new-password') + field('n', 'סיסמה חדשה לסכומים', 'new-password', 'שונה מסיסמת הכניסה.') + field('m', 'הסיסמה החדשה לסכומים, שוב', 'new-password')}
      <div class="lk-e" role="alert"${message ? '' : ' hidden'}>${esc(message)}</div>
      ${how === 'open' && S.env === 'demo' ? '<p class="hint">בהדגמה הסיסמה היא 123456.</p>' : ''}
      ${how === 'open' ? '<button type="button" class="lnk lk-l" data-lk="forgot">שכחתי את הסיסמה לסכומים</button>' : ''}
      ${held && how !== 'forgot' ? '<p class="hint">בלי הסכומים, מה שכתבת ולא נשמר יימחק.</p>' : ''}
      <div class="acts"><button type="button" class="btn" data-lk="${how === 'forgot' ? 'back' : held ? 'drop' : 'cancel'}">${how === 'forgot' ? 'חזרה' : held ? 'המשך בלי הסכומים' : 'ביטול'}</button><button class="btn pri">${ok}</button></div></form>`;
    w.box.querySelector('form').onsubmit = e => { e.preventDefault(); send(w); };
    if ($('modal').contains(w.box)) w.box.querySelector('input').focus();
  }
  function tell(w, text, at) {
    const e = w.box.querySelector('.lk-e');
    e.textContent = text; e.hidden = !text;
    const f = at && w.box.querySelector('#lk-' + at);
    if (f) { f.focus(); f.select(); }
    return false;
  }
  function show(how, { then = null, cell = null } = {}) {
    const m = $('modal'), old = kept();
    if (old) {
      old.then = then ?? old.then;
      if (cell) {
        const had = covers(old), typed = [...old.box.querySelectorAll('input')].map(i => i.value);
        old.cell = cell;
        if (!had && !old.busy) { draw(old, old.how); old.box.querySelectorAll('input').forEach((i, n) => { i.value = typed[n] ?? ''; }); }
      } else if (!old.busy && !old.aside) old.box.querySelector('input').focus();
      return;
    }
    closeMenu();
    const under = m.hidden ? null : m.firstElementChild, click = m.onclick, box = document.createElement('div');
    opener ??= openedFrom();
    waiting = null;   /* what was typed is not in the reach of the page while it is locked */
    box.className = 'dlg lk'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const w = win = { box, how, then, under, click, cell, busy: false, burst: performance.now() - typedAt < BURST_MS };
    m.replaceChildren(box); m.hidden = false;
    /* Esc and a click beside the window close it, but never throw away what waits beneath */
    m.onclick = w.onclick = e => {
      const b = e.target.closest('[data-lk],[data-show]'), act = b?.dataset.lk;
      if (b?.dataset.show) {
        const i = w.box.querySelector('#lk-' + b.dataset.show), open = i.type === 'password';
        i.type = open ? 'text' : 'password';
        b.textContent = open ? 'הסתר' : 'הצג'; b.setAttribute('aria-pressed', open); b.setAttribute('aria-label', open ? 'הסתר סיסמה' : 'הצג סיסמה');
        i.focus();
      } else if (w.busy) return;
      else if (act === 'forgot') draw(w, 'forgot'); else if (act === 'back') draw(w, 'open');
      else if (act === 'drop') { win = null; closeModal(); }
      else if (act === 'cancel' || e.target === m && !covers(w)) finish(w, false);
    };
    draw(w, how);
  }
  /* The window goes, and what waited under it is back. */
  function finish(w, opened) {
    const m = $('modal');
    win = null;
    if (w.under) {
      m.replaceChildren(w.under); m.onclick = w.click; m.hidden = false;
      (w.under.querySelector('input:not([type=checkbox]),textarea') ?? w.under.querySelector('button')).focus();
    } else closeModal();
    if (opened) { w.cell?.(); w.then?.(); }
  }
  async function send(w) {
    if (w.busy) return;
    const by = person, val = k => w.box.querySelector('#lk-' + k).value, set = w.how !== 'open';
    if (!set && !val('p').trim()) return tell(w, 'חסרה הסיסמה לסכומים.', 'p');
    if (set) {
      const [now, next, again] = ['a', 'n', 'm'].map(val);
      if (!now.trim()) return tell(w, 'חסרה סיסמת הכניסה לאתר.', 'a');
      if (!next.trim()) return tell(w, 'חסרה סיסמה חדשה לסכומים.', 'n');
      if (next.trim() === now.trim()) return tell(w, 'הסיסמה לסכומים צריכה להיות שונה מסיסמת הכניסה.', 'n');
      if (next.trim() !== again.trim()) return tell(w, 'שתי הסיסמאות החדשות לא זהות.', 'm');
    }
    const b = w.box.querySelector('.pri'), text = b.textContent, fields = [...w.box.querySelectorAll('input')];
    tell(w, ''); w.busy = b.disabled = true; b.textContent = 'רגע…'; for (const f of fields) f.readOnly = true;
    let r;
    try { r = set ? await ENGINE.setMoney(val('a'), val('n').trim()) : await ENGINE.openMoney(val('p')); } catch (e) { console.error(e); r = { ok: false }; }
    w.busy = false;
    if (up() !== w || person !== by) return;
    takeSnapshot(); follow();
    if (r.ok && !on()) {
      for (const f of fields) f.value = '';
      finish(w, true);
      if (set) say('הסיסמה לסכומים נשמרה.');
      return;
    }
    b.disabled = false; b.textContent = text; for (const f of fields) f.readOnly = false;
    /* none was chosen yet, and only now it is known */
    if (!set && first()) return draw(w, 'first');
    tell(w, r.message || FAILED, set ? 'a' : 'p');
  }
  /* the window steps aside for a question, and comes back after it */
  function aside() {
    const w = kept(), m = $('modal'), from = opener;
    if (!w) return null;
    w.aside = true;
    return () => {
      if (win !== w || !w.aside || !m.hidden || phase !== 'ok') return;   /* another question took its place, and puts it back */
      w.aside = false;
      m.replaceChildren(w.box); m.onclick = w.onclick; m.hidden = false; opener = from;
      if (on() || w.how !== 'open') w.box.querySelector('input').focus(); else { finish(w, false); w.cell?.(); }
    };
  }
  const keeps = f => !!f && kept()?.under === f;
  const holds = () => { const w = kept(); return !!w && (!!w.cell || !!w.under && edited(w.under)); };
  const hold = back => show(first() ? 'first' : 'open', { cell: back });
  function ask(then) {
    if (!on()) { takeSnapshot(); follow(); }   /* the engine may have said it before its change was heard here */
    if (!on()) { then?.(); return; }
    show(first() ? 'first' : 'open', { then });
  }

  /* ---------- opened and locked ---------- */
  /* Nothing of a sum stays: not in a word that is on the screen for a moment, not in a window, and not where somebody was typing. */
  function shut() {
    held = dragged = false;
    /* what waits for «הבנתי» holds no sum, and stays */
    AI.hold(); closeMenu(); unsay(); if (!toRead) hush(); tip(null); $('tip').innerHTML = '';
    /* the signed addresses of the certificates open them for ten minutes, also outside the page */
    PAPERS.forget(); performance.clearResourceTimings();
    noteLocked();
    GOT.clear();   /* the rows that only stayed for the eye */
    const cell = XL.edit.hold();
    redraw();
    windows().then(() => { if (cell && on() && phase === 'ok') hold(cell); });
  }
  function redraw() {
    repaint();
    if (phase === 'ok' && route() === 'day') keep(paintDay, true);   /* the day draws itself only a moment later */
    AI.paint();
    FORMS.recount();   /* an open window that copies says whether something is still owed */
  }
  /* A window with a sum in it closes as Esc closes it, and whoever waits for its answer hears that there is none.
     The one where something was typed waits under the password. */
  async function windows() {
    const m = $('modal');
    for (let i = 0; i < 6 && on() && !m.hidden && !up(); i++) {
      const f = m.querySelector('form.dlg');
      if (f && edited(f)) { if (sums(f)) show(first() ? 'first' : 'open'); return; }
      if (!sums(m) && !(waiting && sums(waiting))) return;
      m.click();
      for (let j = 0; j < 20; j++) await null;
    }
  }
  /* After every change of the data. True: it was opened or locked now, and the page is drawn again already. */
  function follow() {
    if (on() === was || phase !== 'ok') return false;
    was = on();
    if (was) { shut(); return true; }
    touched = -Infinity;
    noteOpened();
    redraw();
    const w = up();   /* opened from another tab */
    if (w && !w.busy && w.how === 'open') finish(w, false), w.cell?.();
    return true;
  }
  /* What was typed a moment ago is sent first, and the lock does not wait for the answer. */
  async function close() {
    const by = person, cell = XL.edit.stop();
    if (cell?.then) await Promise.race([cell, new Promise(ok => { setTimeout(ok, 1500); })]);
    if (person !== by) return;
    try { await ENGINE.closeMoney(); } catch (e) { console.error(e); }
    if (person !== by) return;
    takeSnapshot(); follow();
    if (on() && $('modal').hidden) sayMore('הסכומים ננעלו.');
  }

  /* ---------- on the page ---------- */
  const panel = text => `<div class="hold lk-w"><span class="lk-i">${ic('lock', 24)}</span><p><b>הסכומים נעולים</b><br>${text}</p><button type="button" class="btn pri" data-act="money">${first() ? 'בחירת סיסמה לסכומים' : 'פתח את הסכומים'}</button></div>`;
  function button() {
    const b = $('lockb'), shut = on();
    if (!b) return;
    b.hidden = !S.money;
    setHtml(b, ic(shut ? 'lock' : 'unlock', 17) + (shut ? 'הצגת סכומים' : 'נעילת סכומים'));
    b.classList.toggle('shut', shut);
    b.title = shut ? 'הסכומים מוסתרים. הסיסמה לסכומים פותחת אותם.' : `הסכומים גלויים. הם ננעלים לבד אחרי ${minutes()} בלי שימוש.`;
  }
  const prefText = () => first() ? 'עוד לא נבחרה סיסמה, והסכומים מוסתרים' : `פותחת את הסכומים באתר. הם ננעלים לבד אחרי ${minutes()} בלי שימוש.`;
  const prefButton = () => `<button type="button" class="btn sm" data-act="moneyset">${first() ? 'בחירת סיסמה' : 'החלפת סיסמה'}</button>`;

  /* A number that is being typed in a table when this window opens is not a wrong password, and five of those would block
     the right one. Its keys go nowhere, until the hands rest for a moment. */
  let typedAt = -Infinity;
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !(e.key.length === 1 || ['Enter', 'Tab', 'Backspace'].includes(e.key))) return;
    const t = performance.now(), rest = t - typedAt >= BURST_MS;
    if (win?.box.contains(e.target)) {
      if (!win.burst) return;
      if (rest || e.target.value) { win.burst = false; return; }   /* a value there was pasted, and is no number of a table */
      e.preventDefault(); e.stopImmediatePropagation();
    } else if (e.target.closest?.('button,a')) return;
    typedAt = t;
  }, { capture: true });
  addEventListener('pointerdown', () => { typedAt = -Infinity; if (win) win.burst = false; }, { capture: true, passive: true });

  /* «נעילת סכומים» locks the other windows of this browser too. Only «lock» is said, with no password and nothing of the
     account, and a word can never open. The ten minutes without use are of each window by itself. */
  const others = typeof BroadcastChannel === 'function' ? new BroadcastChannel('site-lock') : null;
  if (others) others.onmessage = e => { if (e.data === 'lock' && running() && S.money && !on()) close(); };
  ACT.money = () => { if (on()) return ask(); others?.postMessage('lock'); return close(); };
  ACT.moneyset = () => show(first() ? 'first' : 'change');

  /* A press on the dots themselves asks for the password. Beside them the row or the square is pressed as always. */
  function onDots(e) {
    const t = e.target;
    for (const n of t.childNodes ?? []) if (n.nodeType === 3) for (let i = n.data.indexOf(DOTS); i >= 0; i = n.data.indexOf(DOTS, i + 1)) {
      const r = document.createRange();
      r.setStart(n, i); r.setEnd(n, i + DOTS.length);
      if ([...r.getClientRects()].some(b => e.clientX > b.left - 4 && e.clientX < b.right + 4 && e.clientY > b.top - 3 && e.clientY < b.bottom + 3)) return true;
    }
    return false;
  }
  /* before main.js gives the click to its button */
  document.addEventListener('click', e => { if (on() && phase === 'ok' && e.detail && onDots(e)) { e.preventDefault(); e.stopImmediatePropagation(); ask(); } });

  /* Every use, also while the sums are locked: the engine signs out a page that nobody used for hours. */
  /* `phase` is of main.js, which may still be on its way when the mouse already moves */
  const running = () => typeof phase !== 'undefined' && phase === 'ok';
  let touched = -Infinity;
  const touch = () => {
    const t = performance.now();
    if (!running() || t - touched < TOUCH_MS) return;
    touched = t; ENGINE.touch?.();
  };
  for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, touch, { capture: true, passive: true });
  /* A computer that slept: the first move of the mouse locks what should have been locked. It does not count as use. */
  let looked = -Infinity;
  addEventListener('mousemove', () => {
    const t = performance.now();
    if (!running() || t - looked < WATCH_MS) return;
    looked = t; ENGINE.watch?.();
  }, { capture: true, passive: true });

  return {
    on, ask, panel, hide, bare, veil, unveil, said, button, follow, prefText, prefButton, hold, holds, keeps, aside,
    start() { was = on(); },
    forget() { win = null; was = false; touched = looked = -Infinity; },
  };
})();
