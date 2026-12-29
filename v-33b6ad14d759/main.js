'use strict';
/* The frame around the screens: starting, loading and signing in, routes, sidebar and top bar, search, global keys,
   repainting without losing what the person was doing, and fitting the layout to the window. */

const DESIGN_W = 1200; // the site is laid out for a computer screen; a narrower window shows it scaled down
/* route, icon, title. null is a divider, 0 pushes what follows to the bottom */
const NAV = [['home', 'home', 'סקירה'], ['calendar', 'cal', 'יומן'], ['day', 'route', 'תכנון יום'], ['history', 'clock', 'ימים שעברו'], null,
  ['tables', 'table', 'טבלאות'], ['collect', 'wallet', 'גבייה'], ['data', 'chart', 'נתונים'], 0, ['prefs', 'prefs', 'הגדרות']];

/* U is what the person is looking at: which day, which tab, which cell. S (data.js) is what the engine gave. */
const freshU = () => ({
  day: TODAY, stop: null, dtab: 'stops', props: {}, hov: null,
  cal: { m: monOf(TODAY) }, hist: { tab: 'days', q: '', kind: '', st: '' }, col: { tab: 'cust' }, bi: { m: 'rev', view: 'chart' },
  xl: { f: 'cust', m: monOf(TODAY), r: 1, c: 1, r2: 1, c2: 1, zoom: 1 },
  ai: { open: false, msgs: [] }, pref: 'general', sw: { co: true, eve: true },
});
let U = freshU(), lastRoute = '', shownAt = ''; // the screen that was drawn last, and its address
/* 'load' before the first draw, 'fail' when it could not be read, 'in' for the sign-in screen, 'ok' */
let phase = 'load', failText = '', person = null, leaving = false;

/* The address holds the day, the month or the sheet that is on the screen, and never a name: #day-20261230,
   #calendar-202611, #history-202611, #data-202611, #tables-cash-202611, #certs-20261228. So loading the page again shows
   the same, and going back shows what was there before. Without a month it is the current one. */
const ADDR = /^#([a-z]+)(?:-(cust|cash|det))?(?:-(\d{6}|\d{8}))?$/;
const addrIn = () => {
  const [, r = '', file = '', n = ''] = ADDR.exec(location.hash) ?? [0, /^#([a-z]*)/.exec(location.hash)?.[1]], v = +n, y = Math.floor(v / (v > 999999 ? 1e4 : 100));
  return { r, file, day: v > 999999 && ofDate(toDate(v)) === v ? v : 0, mon: v && v <= 999999 && v % 100 > 0 && v % 100 < 13 && Math.abs(y - dayY(TODAY)) < 10 ? v : 0 };
};
/* 0 when the address is not that of a day's certificates */
const certsDay = () => { const a = addrIn(); return a.r === 'certs' ? a.day : 0; };
const route = () => { const { r } = addrIn(); return certsDay() ? 'certs' : r !== 'certs' && Object.hasOwn(P, r) ? r : 'home'; };
/* the address of a screen as it is now in U */
function addrOf(r) {
  const now = monOf(TODAY), of = m => m && m !== now ? r + '-' + m : r;
  return r === 'day' ? 'day-' + U.day : r === 'calendar' ? of(U.cal.m) : r === 'history' ? of(U.hist.mon) : r === 'data' ? of(U.bi.mon)
    : r === 'tables' && (U.xl.f !== 'cust' || U.xl.m !== now) ? `tables-${U.xl.f}-${U.xl.m}` : r;
}
/* and the other way: what the address says goes into U */
function readAddr() {
  const { r, file, day, mon } = addrIn(), now = monOf(TODAY);
  if (r === 'day' && day && day !== U.day) Object.assign(U, { day, stop: null });
  else if (r === 'calendar') U.cal.m = mon || now;
  else if (r === 'history') U.hist.mon = mon && mon < now ? mon : null;
  else if (r === 'data') U.bi.mon = mon && mon < now ? mon : null;
  else if (r === 'tables' && (U.xl.f !== (file || 'cust') || U.xl.m !== (mon || now))) U.xl = { ...U.xl, f: file || 'cust', m: mon || now, r: 1, c: 1, r2: 1, c2: 1 };
}
/* Another day, month or sheet of the same screen is one more step for the browser's way back. */
const keepAddr = () => { const to = '#' + addrOf(route()); if (route() !== 'certs' && location.hash !== to) history.pushState(null, '', to); };
function go(r, patch) {
  if (patch) Object.assign(U, patch);
  const to = '#' + addrOf(r);
  if (location.hash === to) render(); else if (r === route()) { keepAddr(); render(); } else location.hash = to;
}

/* ---------- sidebar and top bar ---------- */
function sideHtml(r) {
  const at = r === 'certs' ? certsDay() : U.day, cur = r !== 'day' && r !== 'certs' ? r : isPlan(at) ? 'day' : 'history', due = dueCount();
  $('side').dataset.at = cur;
  if (PHONE.matches) return MOBILE.bar(cur);
  return `<div class="brand"><span class="lg">${ic('truck', 19)}</span><div><b>אדם הובלות</b><small>אתר הניהול</small></div></div><nav class="nav">`
    + NAV.map(x => x ? `<a href="#${x[0]}" title="${x[2]}"${x[0] === cur ? ' aria-current="page"' : ''}>${ic(x[1])}${x[2]}${x[0] === 'collect' && due ? `<span class="cnt">${due}</span>` : ''}</a>`
      : x === 0 ? '<span class="grow"></span>' : '<div class="sep"></div>').join('')
    + `</nav><button type="button" class="who" data-act="me" aria-haspopup="menu"><span class="av">${ic('user', 16)}</span><div><b>המוביל</b><small>החשבון של האפליקציה</small></div></button>`;
}
function crumbHtml(r) {
  const certs = r === 'certs', day = certs ? certsDay() : U.day, plan = isPlan(day);
  if (r !== 'day' && !certs) return `<b>${NAV.find(x => x && x[0] === r)[2]}</b>`;
  /* on a phone the last of them is an arrow without words (mobile.css) */
  const back = PHONE.matches ? ' aria-label="חזרה"' : '';
  return `<a href="#${plan ? 'calendar' : 'history'}"${back}>${plan ? 'יומן' : 'ימים שעברו'}</a>${ic('chevL', 14)}${certs ? `<a href="#day"${back}>${dmid(day)}</a>${ic('chevL', 14)}<b>אישור תעודות</b>` : `<b>${dmid(day)}</b>`}`;
}
const setHtml = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; } };
/* The parts of the frame are written only when they changed. The search box is made once and never written again,
   so nothing that happens behind it takes its text or its focus. */
function paintFrame() {
  const r = route(), t = $('top');
  setHtml($('side'), sideHtml(r));
  if (!$('q')) {
    t.innerHTML = `<div class="crumb" id="crumb"></div><span class="demo" id="env" hidden></span><span class="saving" id="saving" role="status"></span><span class="grow"></span>
      <div class="srch">${ic('search', 16)}<input id="q" placeholder="חיפוש לקוח, כתובת, טלפון או תעודה" aria-label="חיפוש בכל האספקות" autocomplete="off" dir="auto" role="combobox" aria-controls="sres" aria-expanded="false" aria-autocomplete="list"><div class="sres" id="sres" role="listbox" aria-label="אספקות" hidden></div></div>
      <button type="button" class="btn" id="lockb" data-act="money" hidden></button>${AI.OFF ? '' : `<button type="button" class="btn blue" id="aibtn" data-act="ai">${ic('spark', 17)}עוזר</button>`}`;
    SEARCH.bind();
  }
  setHtml($('crumb'), crumbHtml(r)); LOCK.button();
  const env = { demo: 'הדגמה · נתונים מומצאים', test: 'נתוני ניסיון' }[S.env];
  $('env').hidden = !env; $('env').textContent = env ?? ''; $('env').dataset.env = S.env;
  paintState();
}
/* What the server is doing: saving, not reachable, or earlier months that did not arrive. */
/* A page that stays open for days keeps the version it was opened with. When the mover comes back to it, and every
   quarter of an hour, it asks which version is on the site, and offers the new one. It never loads itself again:
   the mover may be in the middle of something. Only a built page has its version written on it. */
const NEWER = (() => {
  const NAME = /<meta name="courier-site" content="([^"]+)"/, mine = document.querySelector('meta[name=courier-site]')?.content, GAP = 15 * 60e3;
  let last = Date.now();
  const look = async () => {
    if (!mine || NEWER.found || document.hidden || Date.now() - last < GAP) return;
    last = Date.now();
    try {
      const r = await fetch(location.pathname, { cache: 'no-store' }), is = r.ok && NAME.exec(await r.text())?.[1];
      if (is && is !== mine) { NEWER.found = true; paintState(); }
    } catch { /* no connection: at the next look */ }
  };
  setInterval(look, 60e3);
  document.addEventListener('visibilitychange', look);
  return { found: false };
})();
/* What another device did while this page is open and seen: once a minute, as in the app. The engine asks how much changed and
   reads only that. Nothing is asked while something is typed, pressed, dragged or saved: the minute waits for it, and the
   engine asks `free` again before it reads. Coming back to the page reads by itself (the engine). */
{
  const GAP = 60e3;
  let last = 0;
  const free = () => phase === 'ok' && !leaving && !document.hidden && !S.busy && !MONTHS_IN.loading() && !held && !dragged && !draft && !XL.edit.mode() && !XL.edit.unsaved()
    && !typedWindow() && !typing.has(document.activeElement);
  const look = () => {
    if (phase !== 'ok') { last = 0; return; }
    last ||= Date.now(); // what the page has now was read just before
    if (Date.now() - last < GAP || !free()) return;
    last = Date.now();
    ENGINE.look(free);
  };
  setInterval(look, 5e3);
}
let saveT = 0, saving = false;
function paintState() {
  const s = $('saving'), busy = phase === 'ok' && !!S.busy;
  if (busy !== saving) {
    saving = busy; clearTimeout(saveT);
    /* most saves take a moment, and a word that only flickers says nothing */
    if (busy) saveT = setTimeout(() => { s.textContent = 'שומר…'; }, 400);
    else if (s.textContent) { s.textContent = S.offline || S.saved === false ? '' : 'נשמר'; saveT = setTimeout(() => { s.textContent = ''; }, 2000); }
  }
  setHtml($('line'), phase !== 'ok' ? '' : S.offline ? `${ic('info', 16)}<span>${esc(S.offline)}${draft?.held ? ' ההערה שכתבת מחכה, ותישמר כשהחיבור יחזור.' : ''}</span>`
    : MONTHS_IN.failed() ? `${ic('info', 16)}<span>חלק מהחודשים הקודמים לא נטענו.</span><button type="button" class="lnk" data-act="mretry">נסה שוב</button>`
    : NEWER.found ? `${ic('info', 16)}<span>יש גרסה חדשה של האתר.</span><button type="button" class="lnk" data-act="newer">רענן עכשיו</button>` : '');
  $('line').hidden = !$('line')._html;
  paintTold();
}
/* What another device did to a change that was made here (rule 46). It stays on every screen until «הבנתי», also when the page is
   loaded again: this tab keeps it, with whose it is, until it is read or the person leaves. */
const TOLD = {
  kept() { try { const k = JSON.parse(sessionStorage.getItem('told')); return k && k.who === person ? k.texts : []; } catch { return []; } },
  keep(texts) { try { if (texts.length) sessionStorage.setItem('told', JSON.stringify({ who: person, texts: texts.map(LOCK.bare) })); else sessionStorage.removeItem('told'); } catch { /* a browser that keeps nothing */ } },
  /* The browser keeps them without their sums, so the engine's own text of one goes before the kept one. */
  texts: () => { const now = S.notices ?? [], bare = now.map(LOCK.bare); return [...new Set([...TOLD.kept().filter(t => !bare.includes(t)), ...now])]; },
};
function paintTold() {
  const texts = phase === 'ok' ? TOLD.texts() : [];
  if (texts.length) TOLD.keep(texts);
  setHtml($('told'), texts.length ? `${ic('info', 16)}<span>${texts.map(t => esc(LOCK.veil(t))).join('\n')}</span><button type="button" class="lnk" data-act="toldok">הבנתי</button>` : '');
  $('told').hidden = !texts.length;
  UPLOAD.paint();
}
ACT.toldok = async () => { const texts = TOLD.texts(); await ENGINE.run('noticesRead', { texts }); TOLD.keep([]); takeSnapshot(); paintTold(); };

/* ---------- search over all the deliveries that were loaded ---------- */
const SEARCH = (() => {
  const MAX = 8, plain = s => String(s ?? '').toLowerCase().replace(/[׳`´’]/g, "'").replace(/[״“”]/g, '"');
  const digits = s => String(s).replace(/\D/g, '').replace(/^972/, '0');
  let on = null; // the id of the marked delivery
  /* every word has to be found; a phone is found by three digits and up, with or without its dashes. The 10 of «הרצל 10» starts
     a number: it is not a piece of a phone or of a certificate. «ימים שעברו» searches by it too. */
  function match(text) {
    const words = plain(text).split(/\s+/), num = /^[\d\s+()-]+$/.test(text) ? digits(text) : '';
    return x => { const hay = plain([who(x), x.addr, x.cert].join(' ')), tel = digits(x.phone); return words.every(w => (/^\d{1,2}$/.test(w) ? (' ' + hay).search('\\D' + w) >= 0 : hay.includes(w)) || (/^\+?\d[\d-]{2,}$/.test(w) && tel.includes(digits(w)))) || (num.length > 2 && digits(x.phone).includes(num)); };
  }
  const hits = text => S.d.filter(match(text)).sort((a, b) => b.day - a.day);   /* the newest is first */
  function find() {
    const q = $('q'), box = $('sres'), s = q.value.trim();
    if (!s) return close();
    const all = hits(s), list = all.slice(0, MAX);
    if (!list.some(x => x.id === on)) on = null;
    const more = all.length - list.length;
    box.innerHTML = (list.map(x => `<button type="button" role="option" tabindex="-1" id="sr-${esc(x.id)}" data-act="day" data-day="${x.day}" data-stop="${esc(x.id)}"${x.id === on ? ' class="on" aria-selected="true"' : ' aria-selected="false"'}><b>${esc(who(x))}</b><small>${dshortY(x.day)} · ${esc(x.city)}${x.cert ? ' · ' + certH(x) : ''}</small></button>`).join('')
      || '<div class="none">לא נמצאה אספקה מתאימה</div>')
      + (more ? `<div class="none">ועוד ${delT(more)}. אפשר להוסיף מילה כדי לצמצם.</div>` : '') + (MONTHS_IN.loading() ? '<div class="none">חודשים קודמים עוד נטענים.</div>' : '');
    box.hidden = false;
    q.setAttribute('aria-expanded', 'true');
    if (on) q.setAttribute('aria-activedescendant', 'sr-' + on); else q.removeAttribute('aria-activedescendant');
  }
  function close(clear) {
    const q = $('q');
    if (!q) return;
    if (clear) q.value = '';
    on = null; $('sres').hidden = true;
    q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant');
  }
  function step(by) {
    const list = [...$('sres').querySelectorAll('button')], n = list.length;
    if (!n) return;
    const i = list.findIndex(b => b.dataset.stop === on);
    on = list[i < 0 ? (by > 0 ? 0 : n - 1) : (i + by + n) % n].dataset.stop;
    find();
    $('sres').querySelector('.on').scrollIntoView({ block: 'nearest' });
  }
  function bind() {
    const q = $('q'), box = $('sres');
    q.oninput = () => { on = null; find(); };
    q.onfocus = find;
    q.onkeydown = e => {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (box.hidden) find(); step(e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'Enter') { e.preventDefault(); (box.querySelector('.on') ?? box.querySelector('button'))?.click(); }
      else if (e.key === 'Escape') { close(true); q.blur(); }
      else if (e.key === 'Tab') close();
    };
    /* keeps the cursor in the box until the click is done */
    box.onmousedown = e => e.preventDefault();
    /* the click itself is a data-act like any other; the box is emptied after it */
    box.onclick = e => { if (e.target.closest('button')) setTimeout(() => { close(true); q.blur(); }); };
  }
  return { bind, close, match, refresh: () => { if ($('sres') && !$('sres').hidden) find(); } };
})();

/* ---------- repainting without losing the place ---------- */
/* A field whose text was typed and not handed over yet ('change' did not come). */
const typing = new WeakSet(), givenBack = new WeakSet();
document.addEventListener('input', e => typing.add(e.target), true);
document.addEventListener('change', e => typing.delete(e.target), true);
/* The browser sends no 'change' for text that a script put back, so the page sends it when the field is left. */
const handOver = t => { if (givenBack.has(t) && typing.has(t)) { givenBack.delete(t); t.dispatchEvent(new Event('change', { bubbles: true })); } };
document.addEventListener('focusout', e => { if (e.target.isConnected) handOver(e.target); }, true);

/* A field that is taken off the page tells its text as if the person had left it. While a repaint takes it off, it is
   still being typed, so nothing is told. */
let quiet = false;
for (const ev of ['change', 'blur', 'focusout']) addEventListener(ev, e => { if (quiet) e.stopImmediatePropagation(); }, true);

/* how to find the same element after its screen was drawn again */
function pathOf(el) {
  const out = [];
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    if (e.id) { out.unshift('#' + CSS.escape(e.id)); break; }
    const own = ['act', 'id', 'day', 'stop', 'k', 'v'].filter(k => e.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(e.dataset[k])}"]`).join('');
    out.unshift(own ? e.localName + own : `${e.localName}:nth-child(${[...e.parentElement.children].indexOf(e) + 1})`);
  }
  return out.join(' > ');
}
/* Runs draw, and then puts back the focus with its cursor. all: also the scrolling, and text that is still being typed. */
function keep(draw, all) {
  const app = $('app'), f = document.activeElement, inside = f && f !== document.body && app.contains(f) && !$('modal').contains(f);
  const scrolled = !all ? [] : [...app.querySelectorAll('*')].filter(e => e.scrollTop || e.scrollLeft).map(e => [e, pathOf(e), e.scrollTop, e.scrollLeft]);
  const fields = !all ? [] : [...app.querySelectorAll('input,textarea')].filter(e => typing.has(e) && !$('modal').contains(e)).map(e => [e, pathOf(e), e.value]);
  const was = inside && { el: f, path: pathOf(f), sel: 'selectionStart' in f ? [f.selectionStart, f.selectionEnd, f.selectionDirection] : null };
  quiet = !!all;
  try { draw(); } finally { quiet = false; }
  const again = (el, path) => { if (el.isConnected) return null; try { return app.querySelector(path); } catch { return null; } };
  for (const [el, path, value] of fields) {
    const n = again(el, path);
    if (n && 'value' in n) { n.value = value; typing.add(n); givenBack.add(n); }
  }
  for (const [el, path, top, left] of scrolled) { const n = el.isConnected ? el : again(el, path); if (n) { n.scrollTop = top; n.scrollLeft = left; } }
  if (was) {
    const n = again(was.el, was.path);
    /* a screen may have moved the focus by itself, and that is its choice */
    if (n && (document.activeElement === document.body || !document.activeElement)) {
      n.focus({ preventScroll: true });
      if (was.sel && was.sel[0] !== null) try { n.setSelectionRange(...was.sel); } catch { /* a number field has no cursor to set */ }
    }
  }
}

/* While a button is held down or something is dragged, the page stays as it is: an element that is replaced
   between the press and the release loses its click. */
let held = false, dragged = false, owed = false; // day.js reads these too
const release = () => { held = dragged = false; if (owed) setTimeout(() => { if (owed && !held && !dragged) repaint(); }); };
addEventListener('pointerdown', () => { held = true; }, true);
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { if (!dragged) release(); }, true);
addEventListener('dragstart', () => { dragged = true; }, true);
for (const ev of ['drop', 'dragend', 'blur']) addEventListener(ev, e => { if (ev !== 'blur' || e.target === window) release(); }, true);

/* ---------- drawing ---------- */
function drawView(r) {
  const v = $('view');
  if (phase === 'load') { v.innerHTML = loadingHtml('הנתונים נטענים…'); return; }
  if (phase === 'fail') { v.innerHTML = failedHtml(failText, 'retry'); return; }
  try {
    v.innerHTML = P[r].html();
    if (r !== lastRoute) v.scrollTop = 0;
    P[r].mount?.();
  } catch (e) {
    /* one screen that cannot be drawn does not take the menu with it */
    console.error(e);
    v.innerHTML = failedHtml('העמוד לא נפתח. נסה שוב, או רענן את הדפדפן.', 'redraw');
  }
}
function render() {
  if (phase === 'in') return;
  const r = route(), same = r === lastRoute;
  closeMenu(); tip(null);
  if (U.stop && (r !== 'day' || byId(U.stop)?.day !== U.day)) U.stop = null;
  if (!same) SEARCH.close(true);
  /* An order that was not approved waits in its day, and the mover is told once that it did not change the route. */
  const left = phase === 'ok' && propDays().find(d => !U.props[d].told && (r !== 'day' || U.day !== d));
  if (left) {
    U.props[left].told = true;
    say(`הסדר החדש של ${dshort(left)} עוד לא הוחל. הוא מחכה שם עד שתחיל או תבטל אותו.`);
  }
  const draw = () => { paintFrame(); drawView(r); AI.paint(); };
  drawUnder(() => same ? keep(draw) : draw());
  lastRoute = phase === 'ok' ? r : '';
  if (phase === 'ok' && r !== 'certs' && location.hash !== '#' + addrOf(r)) history.replaceState(null, '', '#' + addrOf(r));
  shownAt = phase === 'ok' ? location.hash : '';
}

/* After the data changed: a screen that can repaint a part of itself has P.<name>.repaint(). The scrolling, the
   focus and half-typed text stay either way. An open menu or dialog stays open. */
function repaint() {
  if (phase !== 'ok' || LOCK.follow()) return;
  if (held || dragged) { owed = true; return; }
  owed = false;
  dropPassed();
  const r = route();
  if (r !== lastRoute) return render();
  if (U.stop && byId(U.stop)?.day !== U.day) U.stop = null;
  drawUnder(() => keep(() => {
    paintFrame();
    if (!P[r].repaint) return drawView(r);
    try { P[r].repaint(); } catch (e) { console.error(e); drawView(r); }
  }, true));
  SEARCH.refresh();
}

/* ---------- light and dark ---------- */
const nightSky = matchMedia('(prefers-color-scheme: dark)');
function paintLook() {
  /* the engine has the look of the account only after it was read. Until then, and at the sign-in, it is the last one of this browser */
  if (phase === 'ok' && person && S.account?.email === person) LOOK.keep(S.settings.look);
  LOOK.paint();
  /* the colors of the mover's legend come from where the Excel files take them */
  for (const [k, c] of Object.entries(S.inks ?? {})) document.documentElement.style.setProperty('--x-' + k, '#' + c);
}
nightSky.addEventListener('change', () => { paintLook(); if (S.settings?.look === 'device') repaint(); });

/* a window narrower than the design width shows the whole site scaled down, like a picture of the real screen.
   A phone has a layout of its own (mobile.css), at its real size. */
function fit() {
  const app = $('app');
  if (PHONE.matches) return MOBILE.fit(app);
  const k = Math.min(1, innerWidth / DESIGN_W);
  app.style.top = '0px';
  app.style.width = k < 1 ? DESIGN_W + 'px' : '';
  app.style.height = innerHeight / k + 'px';
  app.style.transform = k < 1 ? `scale(${k})` : '';
}
/* turned on its side, or made wider: what is drawn in another way for a phone is drawn again */
PHONE.addEventListener('change', () => {
  /* an open cell of a table stays open, and what is half typed in it is not written */
  const cell = route() === 'tables' && phase === 'ok' && !LOCK.on() ? XL.edit.hold() : null;
  fit(); closeMenu();
  if (route() === 'tables') render(); else repaint();
  cell?.();
});

/* ---------- clicks and keys ---------- */
/* A quick second click, also of a double click, is part of the first press. The screen may have changed under the pointer
   meanwhile, and then the second one would mark the next customer as paid, take back what the first one did, or close
   the window that just opened. Not every computer counts it as a double click, so the time and the place decide.
   Pressing the same button again and again, such as an arrow, still counts every time. */
const QUICK_MS = 600, KEY_MS = 1200, MOVED_MS = 400;
let press = null, mouse = null, moved = null, down = null;
const pressOf = el => { const b = el?.closest?.('button,a,[data-act]'); return [b?.getAttribute('aria-label') || b?.textContent.trim(), b?.dataset.id, b?.dataset.stop].join('|'); };
/* and on which layer: what lies under a window, a menu or a message is another place, also when neither is a button */
const layerOf = el => el?.closest?.('#modal,#pop,#toast,#sres')?.id ?? '';
const spotOf = el => layerOf(el) + '>' + pressOf(el);
const samePlace = (a, e) => !!a && Math.hypot(a.x - e.clientX, a.y - e.clientY) < 8;
/* Runs draw, and remembers when it put another button where the pointer rests: a click that was on its way was not meant for it. */
function drawUnder(draw) {
  const under = () => mouse && document.elementFromPoint(mouse.x, mouse.y), was = mouse && pressOf(under());
  try { draw(); } finally { if (mouse && pressOf(under()) !== was) moved = { ...mouse, t: performance.now() }; }
}
addEventListener('mousemove', e => { mouse = { x: e.clientX, y: e.clientY }; if (!samePlace(down, e)) down = null; if (!samePlace(moved, e)) moved = null; }, true); // a press after the pointer went elsewhere and came back is a new one, such as a second drag
/* A table chooses a cell when the button goes down, and opens it on the browser's own double click. So the second press is
   stopped there too when the first one was on something else, such as a menu or «בטל» that closed over the table. */
document.addEventListener('mousedown', e => {
  if (e.button) { down = press = null; return; } // the other button is a press of its own
  const t = performance.now(), now = spotOf(e.target);
  const other = !!down && now !== down.name && samePlace(down, e) && (e.detail > 1 || t - down.t < QUICK_MS);
  if (!other) down = { name: now, x: e.clientX, y: e.clientY };
  down.t = t; down.other = other;
  if (other) { e.preventDefault(); e.stopPropagation(); }
}, true);
document.addEventListener('dblclick', e => { if (down?.other) { e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener('click', e => {
  if (!e.detail) { press = null; return; } // from the keyboard
  const t = performance.now(), now = pressOf(e.target), other = press && now !== press.name;
  if (other && (e.detail > 1 || t - press.t < QUICK_MS && samePlace(press, e)) || t - moved?.t < MOVED_MS && samePlace(moved, e)) {
    if (press) press.t = t;
    e.preventDefault(); e.stopPropagation();
  } else press = { name: now, x: e.clientX, y: e.clientY, t };
}, true);
/* Safari does not give the focus to a pressed button, so nothing could get it back when its window closes. The sheet keeps its own focus. */
document.addEventListener('click', e => {
  const b = e.target.closest?.('button,a[href],[tabindex="0"]'), at = document.activeElement;
  if (b && b !== at && at.contains(b) && !b.closest('#xs')) b.focus({ preventScroll: true });
}, true);
/* The same with keys: a held Enter, or a second Enter or Space soon after the first, does not press also the first answer of the question
   that the first one opened. A Tab, a letter or the mouse between them says that the second is meant. */
let enter = null;
/* Whatever key opened the question, such as Delete, an Enter right after it is not an answer: nobody read it yet. */
let askedAt = -KEY_MS;
new MutationObserver(() => { askedAt = $('modal').hidden ? -KEY_MS : performance.now(); }).observe($('modal'), { childList: true, attributes: true, attributeFilter: ['hidden'] });
document.addEventListener('input', e => { if ($('modal').contains(e.target)) askedAt = -KEY_MS; }, true);
document.addEventListener('keydown', e => {
  const t = performance.now(), was = enter;
  if (/^(Tab|Arrow)/.test(e.key) && $('modal').contains(e.target)) askedAt = -KEY_MS;
  enter = e.key === 'Enter' || e.key === ' ' ? { on: e.target, name: spotOf(e.target), t } : null;
  if (!enter || !e.target.closest?.('button,a,[data-act],#modal input')) return;
  if (e.key === ' ' && !e.target.closest('button,a,[data-act]')) return; // typed in a field
  if (e.repeat ? e.key === 'Enter' : was && was.on !== e.target && (was.name !== enter.name || layerOf(e.target)) && t - was.t < KEY_MS || t - askedAt < KEY_MS && e.target.closest('[data-o]')) { e.preventDefault(); e.stopPropagation(); }
}, true);
document.addEventListener('mousedown', e => {
  enter = null;
  if (!$('pop').hidden && !e.target.closest('#pop')) closeMenu();
  if ($('sres') && !e.target.closest('.srch')) SEARCH.close();
}, true);
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (a) {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;   /* a tab or a window of its own */
    e.preventDefault();
    const to = a.getAttribute('href').slice(1);
    return go(to, to === 'day' && a.closest('.nav') ? { day: planDays()[0] ?? TODAY, stop: null, dtab: 'stops' } : null);
  }
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) ACT[b.dataset.act]?.(b, e);
});
document.addEventListener('keydown', e => {
  const t = e.target;
  if (phase === 'in') return;
  if (e.key === 'Escape') {
    if (!$('modal').hidden) { e.preventDefault(); $('modal').click(); }
    else if (!$('pop').hidden) closeMenu();
    else if (t.closest?.('#ai')) AI.toggle(false);
    return;
  }
  if (e.key === 'Tab' && !$('modal').hidden) {
    /* the keyboard stays in the open dialog */
    const list = [...$('modal').querySelectorAll('button,input,select,textarea,a[href]')].filter(x => !x.disabled && x.offsetParent), i = list.indexOf(document.activeElement);
    if (list.length && (i < 0 || i === (e.shiftKey ? 0 : list.length - 1))) { e.preventDefault(); list.at(e.shiftKey ? -1 : 0).focus(); }
    return;
  }
  if (e.key === 'Enter' && t.matches?.('input')) handOver(t);
  if (e.key === 'Enter' && t.matches?.('[data-act][tabindex]')) { e.preventDefault(); t.click(); return; }
  if (e.key === '/' && !AI.OFF && phase === 'ok' && !e.ctrlKey && !e.metaKey && !e.altKey && $('modal').hidden && !t.matches?.('input,textarea,select') && t.id !== 'xs') { e.preventDefault(); AI.toggle(true); }
});
/* also what was typed and not left yet: the note of a stop, and an open cell */
addEventListener('beforeunload', e => {
  if (phase === 'ok' && (S.busy || typedWindow() || draft || propDays().length || XL.edit.mode() || XL.edit.unsaved())) e.preventDefault();
});

/* ---------- the person: signing out, and a session that ended ---------- */
ACT.me = b => {
  menu(`<div class="ph2" dir="ltr" style="text-align:end">${esc(S.account?.email ?? '')}</div><hr><button type="button" class="mi" data-act="guide">${ic('info', 16)}איך עובד היום</button><button type="button" class="mi" data-act="signout">${ic('out', 16)}יציאה מהחשבון</button>`, b);
  /* the box is at the bottom of the screen, so its menu opens above it */
  const p = $('pop');
  p.style.width = b.offsetWidth + 'px';
  p.style.top = b.offsetTop - p.offsetHeight - 6 + 'px';
  p.querySelector('button').focus();
};
ACT.signout = () => {
  closeMenu();
  CERTS.leaving(async () => {
    /* signing out is for all the windows of this browser, and another one may still send files */
    const elsewhere = await UPLOAD.elsewhere();
    if (phase === 'in') return;
    const cell = XL.edit.unsaved(), waits = propDays().map(dshort), left = [cell && cell + '.', draft && 'ההערה שכתבת לא נשמרה.', CERTS.away() && 'מה ששינית בתעודה שעברה ליום אחר עוד לא אושר.', LOCK.holds() && 'מה שכתבת לפני הנעילה לא נשמר.',
      waits.length && `הסדר החדש של ${waits.join(', ')} עוד לא הוחל.`].filter(Boolean).join(' ');
    if (elsewhere || UPLOAD.uploading()) ask('יש תעודות שעוד לא הועלו', 'אם יוצאים עכשיו, צריך להעלות אותן שוב.' + (left && ' ' + left), [['צא בכל זאת', '', leave], ['ביטול', '']]);
    else if (S.busy) ask('יש שינויים שעוד נשמרים', 'אם יוצאים עכשיו, הם עלולים ללכת לאיבוד.' + (left && ' ' + left), [['צא בכל זאת', '', leave], ['ביטול', '']]);
    else if (left) { ask('לצאת בלי לשמור?', left + ' אם יוצאים עכשיו, זה יימחק.', [['צא בלי לשמור', '', leave], ['ביטול', '']]); stayFirst(); }
    else leave();
  });
};
/* The last changes are still sent, so the page stays, and takes nothing more: what is typed in it now would go with it. */
let leaveT = 0;
function setLeaving(on) {
  leaving = on; clearTimeout(leaveT);
  for (const id of ['side', 'main', 'ai', 'toast']) $(id).inert = on;
  const say = () => {
    const m = $('modal'), title = S.busy ? 'השינויים נשמרים' : 'יציאה מהחשבון';
    m.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="${title}" aria-busy="true" tabindex="-1"><h2>${title}</h2><p role="status">היציאה תסתיים בעוד רגע.</p></div>`;
    m.onclick = null; m.hidden = false; m.firstElementChild.focus();
  };
  if (on) { if (S.busy) say(); else leaveT = setTimeout(say, 400); }
}
/* «Back» can bring this page as it was left, from the browser's memory: with customers, and maybe after the person signed out. It starts again. */
addEventListener('pageshow', e => { if (e.persisted) { document.documentElement.style.visibility = 'hidden'; location.reload(); } });
/* The tab is closed before the last changes were sent: whoever opens the site next at this computer is not signed in. */
addEventListener('pagehide', () => { if (leaving) ENGINE.forgetHere?.(); });
async function leave() {
  setLeaving(true);
  let r;
  try { r = await ENGINE.signOut(); } catch { r = { ok: false }; }
  if (!leaving) return; // the session already left this browser (changed), and only the server was slow to say so
  setLeaving(false); closeModal();
  if (r && r.ok === false) return say(r.message || 'היציאה לא הצליחה. נסה שוב בעוד רגע.');
  signedOut();
}
function signedOut() {
  setLeaving(false);
  forgetPerson(true); U = freshU(); person = null;
  history.replaceState(null, '', '#home');
  signIn('');
}
/* What the screens remember by themselves, and the next person at this computer must not get. */
function forgetPerson(gaveUp) {
  closeModal(); closeMenu(); hush(); draft = null; TOLD.keep([]);
  AI.forget(); CERTS.forget(); UPLOAD.forget(gaveUp); OFFROUTE.forget(); GOT.clear(); XL.edit.forgetPerson(); LOCATE.forget(); TRAVEL.forget(); LOCK.forget();
}
const hush = () => { clearTimeout(toastT); toRead = ''; saying = staying = false; $('toast').classList.remove('on'); $('toast').innerHTML = ''; };
/* Nothing of the business stays on the page behind the sign-in screen. */
function signIn(message) {
  const lost = message && phase === 'ok' && (typedWindow() || XL.edit.typed());
  phase = 'in'; owed = false; lastRoute = '';
  closeModal(); closeMenu(); tip(null); SEARCH.close(true);
  MONTHS_IN.forget();
  for (const id of ['view', 'ai', 'side', 'crumb', 'sres', 'told']) if ($(id)) { $(id).innerHTML = ''; $(id)._html = ''; }
  hush(); UPLOAD.paint();
  $('app').hidden = true;
  fit();
  SIGNIN.show(message, person ?? '', open);
  if (lost) SIGNIN.unsaved();
  SIGNIN.waits(S.intake);
}

/* ---------- starting ---------- */
/* The page is drawn when the months around today arrived; the rest of the year comes behind it. */
let entries = 0;
async function open() {
  const mine = ++entries;
  SIGNIN.hide();
  $('app').hidden = false;
  takeSnapshot(); paintLook();
  const now = monOf(TODAY), email = S.account?.email ?? null;
  /* the same person comes back to the place they left; another one starts from the beginning */
  if (person !== email) { if (person) forgetPerson(); person = email; MONTHS_IN.forget(); U = freshU(); readAddr(); }
  phase = 'load'; lastRoute = '';
  fit(); render();
  const slow = setTimeout(() => { const p = $('view').querySelector('.hold p'); if (phase === 'load' && p) p.textContent = 'הנתונים נטענים. זה יכול לקחת עד חצי דקה.'; }, 5000);
  const r = await MONTHS_IN.load(addMon(now, -1), addMon(now, 1));
  clearTimeout(slow);
  if (mine !== entries || phase !== 'load') return; /* somebody else came in meanwhile, and that has a load of its own */
  phase = r.ok ? 'ok' : 'fail'; failText = r.message;
  LOCK.start(); paintLook(); render();
  if (r.ok) rest();
}
const rest = () => MONTHS_IN.load(addMon(monOf(TODAY), -12), addMon(monOf(TODAY), 1));
ACT.retry = open;
ACT.redraw = () => render();
ACT.newer = () => location.reload();
ACT.mretry = b => b.dataset.m ? MONTHS_IN.load(+b.dataset.m, +b.dataset.m) : MONTHS_IN.again();

function changed() {
  const old = S, had = person;
  takeSnapshot(); paintLook();
  if (phase === 'in') { if (S.account?.email && !SIGNIN.busy()) open(); else { UPLOAD.paint(); SIGNIN.waits(S.intake); } return; } /* signed in from another tab */
  if (had && !S.account?.email) { if (leaving) signedOut(); else signIn('ההתחברות פגה. התחבר שוב.'); return; }
  if (had && S.account.email !== had) { setLeaving(false); return open(); } /* another tab went to another account */
  if (phase !== 'ok' || LOCK.follow()) return;
  if (old.offline && !S.offline) { if (draft?.held === 'line' && !noteOpen()) saveNote(); monBack(); }
  /* saving comes and goes with every change, and is not a reason to draw a whole screen */
  if (Object.keys(S).every(k => k === 'busy' || k === 'saved' || k === 'offline' || k === 'intake' || S[k] === old[k])) { paintState(); if (S.intake !== old.intake && route() === 'certs') repaint(); return; }
  repaint();
}
async function start() {
  ENGINE.onChange(changed);
  /* The browser's way back does not leave a window over another screen. With something typed in it, or in the one that
     waits under a question, the screen stays: the step back is taken again only when the mover gives the text up. */
  addEventListener('popstate', () => {
    if ($('modal').hidden || phase !== 'ok' || location.hash === shownAt) return;
    if (!typedWindow()) return shutWindows();
    history.pushState(null, '', shownAt);
    leaveWindow(() => history.back());
  });
  addEventListener('hashchange', () => { if (location.hash === shownAt) return; readAddr(); render(); });
  addEventListener('resize', fit);
  new MutationObserver(() => $('aibtn')?.setAttribute('aria-pressed', !$('ai').hidden)).observe($('ai'), { attributes: true, attributeFilter: ['hidden'] });
  paintLook(); fit(); render();
  let r;
  try { r = await ENGINE.ready(); } catch (e) { console.error(e); phase = 'fail'; failText = LOAD_FAILED; ACT.retry = () => location.reload(); return render(); }
  takeSnapshot();
  if (r.signedIn) return open();
  person = r.email ?? null;
  signIn(r.message ?? '');
}
/* Another site must not show this one inside its page and lead the mouse to its buttons. The demo has nothing to lose. */
if (self !== top && ['test', 'real'].includes(window.SITE_CONFIG?.env)) document.body.textContent = 'האתר נפתח רק בחלון משלו.';
else start();
