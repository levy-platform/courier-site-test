'use strict';
/* ---------- certificates from this computer ----------
   Choosing files and dropping them, always for one day that is said in words, and the strip under the top bar that says what
   became of them. The rules are the engine's (certUpload, S.intake): which files, their pages, what is read again, the words.
     UPLOAD.zone(day, look)   the drop place with its button. look: 'row' in a list, 'big' in an empty place, 'side' in a narrow list
     UPLOAD.coming(day)       something is on its way to this day
     UPLOAD.left(day)         files of this day did not go up, and nothing is on its way
     UPLOAD.opening(day)      the approval of this day is on its way, and with it the news of the strip is seen
     UPLOAD.paint()           main.js: the strip, after every change
     UPLOAD.elsewhere()       another window of this person has files that were not sent yet
     UPLOAD.forget(gaveUp)    another person. gaveUp: this one signed out here, and was asked about the files

   LEFT: when the page is gone before everything was sent, or another window signed out, it is said afterwards what was not. Only how many and to which day is kept,
   in this browser, with a mark of whose it is: no name and no picture. */

Object.assign(IC, { up: '<path d="M12 20V9M7 13.5l5-5 5 5M5 4h14"/>' });

const UPLOAD = (() => {
  const TYPES = '.pdf,.jpg,.jpeg,.png,.webp,.heic', MANY = 60, FAILED = 'הקבצים לא נקלטו. נסה שוב בעוד רגע.';
  const NONE = { text: '', running: false, uploading: false, left: [], days: [], failed: [], notes: [] };
  let refused = [], taking = 0, opened = null, visit = 0, stale = null;
  const now = () => S.intake ?? NONE, busy = () => taking > 0 || now().running;
  const dayT = d => `יום ${WEEKDAYS[wdi(d)]} ${dshortY(d)}`, toDay = d => 'ל' + dayT(d);
  const shut = d => S.days[d]?.state === 'closed';
  const coming = d => busy() && now().days.includes(d), left = d => !coming(d) && now().left.some(l => l.day === d);

  /* ---- the files ---- */
  async function take(day, files) {
    if (!files.length) return;
    const mine = visit;
    let r;
    taking++; paint();
    try {
      r = await ENGINE.certUpload(day, files.map(f => ({ name: f.name, size: f.size, read: async () => new Uint8Array(await f.arrayBuffer()) })));
    } catch { r = { ok: false }; }
    /* somebody else sits here now, and hears of nothing */
    if (visit !== mine) return;
    taking--;
    /* When the session ended in the middle, what was not sent waits behind the sign-in screen for the same person. */
    if (!r.ok && phase === 'in') refused.push(...files.map(f => `${f.name}: ${r.message || FAILED}`));
    else if (r.locked) LOCK.ask(); else if (!r.ok) say(r.message || FAILED);
    refused.push(...r.rejected ?? []);
    paint();
  }
  /* A folder that was dropped by mistake may hold a whole album, and what is uploaded is read by a paid service. */
  function send(day, files) {
    if (files.length <= MANY) return take(day, files);
    ask(`להעלות ${files.length} קבצים ${toDay(day)}?`, 'זה הרבה לתעודות של יום אחד.', [['העלה את כולם', '', () => take(day, files)], ['ביטול', '']]);
    stayFirst();
  }
  /* One field for the whole site, outside the screens: they are drawn again while the window of the files is open. */
  const field = document.createElement('input');
  Object.assign(field, { type: 'file', multiple: true, accept: TYPES, id: 'up-file', hidden: true });
  document.body.append(field);
  let going = null;
  function choose(day) { going = { day, person }; field.value = ''; field.click(); }
  field.onchange = () => {
    const files = [...field.files], to = going;
    going = null; field.value = '';
    if (to && to.person === person && phase === 'ok') send(to.day, files);
  };
  /* What was dropped has to be taken at once, before anything is waited for. A folder gives its files, also of folders in it. */
  async function dropped(data) {
    const all = [...data.items ?? []].filter(i => i.kind === 'file').map(i => i.webkitGetAsEntry?.() ?? i.getAsFile()), out = [];
    const walk = async e => {
      if (!e) return;
      if (e instanceof File) return out.push(e);
      if (e.isFile) return new Promise(ok => { e.file(f => { out.push(f); ok(); }, () => { refused.push(`${e.name}: לא ניתן לקרוא את הקובץ.`); ok(); }); });
      const reader = e.createReader();
      for (;;) {
        const some = await new Promise(ok => { reader.readEntries(ok, () => ok([])); });
        if (!some.length) return;
        /* what the computer keeps for itself in a folder is not a file of the mover */
        for (const x of some.sort((a, b) => a.name.localeCompare(b.name, 'he', { numeric: true }))) if (!/^(\.|thumbs\.db$|desktop\.ini$)/i.test(x.name)) await walk(x);
      }
    };
    for (const e of all) await walk(e);
    return out;
  }

  /* ---- the drop place ---- */
  function zone(day, look) {
    if (shut(day)) return '';
    const btn = cls => `<button type="button" class="btn${cls}" data-act="upload" data-day="${day}" aria-label="העלאת תעודות ${toDay(day)}">${ic('up', 16)}העלאת תעודות</button>`;
    if (look === 'side') return `<div class="upz side">${btn('')}<small>${toDay(day)}${PHONE.matches ? '' : ', גם בגרירה לכאן'}</small></div>`;
    if (look === 'big' && coming(day)) return `<div class="upz big" data-coming="${day}"><span class="upi">${ic('doc', 24)}</span><b>התעודות בדרך</b><small>${PHONE.matches ? 'אפשר להוסיף עוד קובצי PDF או תמונות.' : 'אפשר לגרור לכאן PDF או תמונות'}</small>${btn('')}</div>`;
    if (look === 'big') return `<div class="upz big" data-coming=""><span class="upi">${ic('doc', 24)}</span><b>תעודות ${toDay(day)}</b><small>${PHONE.matches ? 'בוחרים קובצי PDF או תמונות מהטלפון.' : 'גוררים לכאן קובצי PDF או תמונות, או בוחרים מהמחשב.'}</small>${btn(' pri')}</div>`;
    return `<div class="upz"><div><b>תעודות ${toDay(day)}</b>${PHONE.matches ? '' : '<small>אפשר לגרור לכאן PDF או תמונות</small>'}</div>${btn('')}</div>`;
  }
  ACT.upload = b => { if (b.dataset.day) choose(+b.dataset.day); else pickDay(); };
  /* the calendar shows a month, so the day is asked for first */
  function pickDay() {
    const m = U.cal.m, first = m === monOf(TODAY) ? planDays()[0] ?? TODAY : m * 100 + 1;
    const f = FORMS.win('העלאת תעודות', FORMS.DAYS, 'בחירת קבצים', async () => { const to = await days.chosen(); if (to) choose(to); return !!to; });
    const days = FORMS.dayPicker(f, 0, Math.min(first, addDays(TODAY, -365)), first);
    days.start();
  }

  /* ---- dropping. The whole screen takes files, and everywhere else they are kept from replacing the site ---- */
  const sign = document.createElement('div');
  sign.id = 'drop'; sign.hidden = true;
  $('app').append(sign);
  /* {day}: here it goes. {text}: why not. null: nothing here takes files */
  function placeOf(e) {
    if (phase !== 'ok' || !$('modal').hidden) return null;
    const r = route(), cell = r === 'calendar' ? e.target.closest?.('.cd[data-day]') : null, day = r === 'day' ? U.day : r === 'certs' ? certsDay() : cell ? +cell.dataset.day : 0;
    if (!day) return r === 'calendar' ? { text: 'שחרר על היום שהתעודות שייכות לו' } : null;
    return shut(day) ? { text: `${dayT(day)} סגור, ואי אפשר להעלות אליו תעודות`, cell, no: true } : { day, text: `שחרר כאן, התעודות ייכנסו ${toDay(day)}`, cell };
  }
  let lit = null, hideT = 0;
  function show(at) {
    clearTimeout(hideT);
    if (lit !== (at?.cell ?? null)) { lit?.classList.remove('up-on', 'up-no'); lit = at?.cell ?? null; }
    lit?.classList.add(at.no ? 'up-no' : 'up-on');
    document.body.classList.toggle('up-drag', !!at);
    sign.hidden = !at;
    if (!at) return;
    const v = $('view');
    sign.className = (route() === 'calendar' ? 'pill' : '') + (at.no ? ' no' : '');
    Object.assign(sign.style, { left: v.offsetLeft + 'px', top: v.offsetTop + 'px', width: v.offsetWidth + 'px', height: v.offsetHeight + 'px' });
    setHtml(sign, `<div>${ic(at.no ? 'info' : 'up', 22)}<b>${esc(at.text)}</b></div>`);
  }
  /* a picture of the page itself that is dragged also says that it is a file */
  const files = e => typeof phase !== 'undefined' && !dragged && [...e.dataTransfer?.types ?? []].includes('Files');
  for (const ev of ['dragenter', 'dragover']) addEventListener(ev, e => {
    if (!files(e)) return;
    e.preventDefault(); e.stopPropagation();
    const at = placeOf(e);
    e.dataTransfer.dropEffect = at?.day ? 'copy' : 'none';
    show(at);
  }, true);
  /* Safari does not say where the pointer went, so the sign waits a moment for the next word of it */
  addEventListener('dragleave', e => { if (!sign.hidden && !e.relatedTarget) { clearTimeout(hideT); hideT = setTimeout(show, 150); } }, true);
  addEventListener('drop', async e => {
    if (!files(e)) return;
    e.preventDefault(); e.stopPropagation();
    const at = placeOf(e), by = person;
    show(null);
    if (!at?.day) return;
    const list = await dropped(e.dataTransfer);
    if (person === by && phase === 'ok') { paint(); send(at.day, list); }
  }, true);

  /* ---- what a page that is gone did not send ----
     Each page keeps a line of its own while it has files that were not sent, and holds a lock of the browser with the same name.
     The browser lets it go with the page: closed, loaded again, crashed, or when the computer was turned off. So whoever gets the lock
     while the line is still there knows that nobody sends those files any more, and holds it until the mover read it: no other window
     says it too. A line of a window that is still sending is never taken.
     When another window signs out, the files of this one go with the session while the page stays. Its line is then told here, once
     the same person is back, and waits in the browser for them when somebody else comes in. */
  const LEFT = (() => {
    const HEAD = 'unsent-', KEEP = 7 * 86400000, locks = navigator.locks;
    /* own: the line of what is sent now. aside: lines of a session that ended here, until somebody signs in. gone: what is told.
       {key, who, text, told, free}. free lets the lock go, and is there once the lock is */
    let own = null, aside = [], gone = [], looked = false, round = 0;
    const get = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
    /* told: nobody sends it any more, so no window has to ask before it signs out */
    const write = o => { try { if (o.text) localStorage.setItem(o.key, JSON.stringify({ who: o.who, at: o.at ?? Date.now(), left: JSON.parse(o.text), ...o.told && { told: true } })); else localStorage.removeItem(o.key); } catch { /* a browser that keeps nothing */ } };
    const free = o => { o.over = true; o.free?.(); };
    /* The lines of this tab, also after it is loaded again: it goes on telling them, though another window that waits for the lock is quicker. */
    const TAB = 'unsent', ours = new Set((() => { try { return JSON.parse(sessionStorage.getItem(TAB)) ?? []; } catch { return []; } })());
    const keepOurs = (key, on) => { try { if (on) ours.add(key); else ours.delete(key); if (ours.size) sessionStorage.setItem(TAB, JSON.stringify([...ours])); else sessionStorage.removeItem(TAB); } catch { /* a browser that keeps nothing */ } };
    function follow() {
      if (!locks) return;
      /* the session is over. The engine kept the files for the same person, or they are gone */
      if (phase === 'in' && !S.intake?.uploading) return lose();
      if (phase !== 'ok') return;
      const who = TRAVEL.mark(person), back = aside;
      aside = [];
      for (const o of back) if (o.who === who) gone.push(o); else free(o);
      if (!looked) { looked = true; look(who); }
      const left = now().left ?? [], text = left.length ? JSON.stringify(left) : '';
      if (text === (own?.text ?? '')) return;
      if (own) { own.text = text; if (own.free) write(own); }
      else if (text) {
        /* the line comes only after its lock, and the lock is held for as long as the page is there */
        const o = own = { key: HEAD + Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join(''), who, text };
        keepOurs(o.key, true);
        locks.request(o.key, () => { write(o); return o.over ? null : new Promise(ok => { o.free = ok; }); }).catch(() => {});
      }
    }
    function lose() {
      if (!own) return;
      if (own.text) { own.told = true; own.at = Date.now(); if (own.free) write(own); aside.push(own); visit++; taking = 0; } else drop(own);
      own = null;
    }
    function look(who) {
      const turn = round, here = [own, ...gone].map(o => o?.key);
      let keys = [];
      try { keys = Object.keys(localStorage).filter(k => k.startsWith(HEAD) && !here.includes(k)); } catch { /* a browser that keeps nothing */ }
      for (const key of keys) if (!(Date.now() - get(key)?.at < KEEP)) write({ key }); else if (get(key).who === who) {
        let o = null;
        locks.request(key, { steal: ours.has(key) && !!get(key).told }, () => {
          const line = get(key);
          if (turn !== round || !line) return;
          o = { key, who, at: line.at, text: JSON.stringify(line.left), told: true };
          return new Promise(ok => { o.free = ok; write(o); gone.push(o); keepOurs(key, true); paint(); });
        }).catch(() => { if (o) { gone = gone.filter(x => x !== o); keepOurs(key); paint(); } });   /* the tab that told it before is back */
      }
    }
    const text = ([day, { n, files }]) => n === 1 ? `${files ? 'קובץ' : 'עמוד'} אחד ליום ${dshortY(day)} לא הועלה. אפשר להעלות אותו שוב.` : `${n} ${files ? 'קבצים' : 'עמודים'} ליום ${dshortY(day)} לא הועלו. אפשר להעלות אותם שוב.`;
    function lost() {
      const days = new Map();
      for (const g of gone) if (g.who === TRAVEL.mark(person)) for (const { day, pages, files } of JSON.parse(g.text)) { const d = days.get(day) ?? { n: 0, files: 0 }; d.n += pages + files; d.files += files; days.set(day, d); }
      return [...days].sort(([a], [b]) => a - b).map(text);
    }
    const drop = o => { o.text = ''; write(o); free(o); keepOurs(o.key); };
    const read = () => { gone.forEach(drop); gone = []; };
    /* gaveUp: whoever signs out here was asked about the files. Somebody else who comes in was not, and the lines wait for their owner. */
    const forget = gaveUp => {
      if (gaveUp) { if (own) drop(own); own = null; read(); } else { lose(); [...aside, ...gone].forEach(free); aside = []; gone = []; }
      round++; looked = false;
    };
    /* Another window of the same person still sends. */
    async function elsewhere() {
      try {
        const held = new Set((await locks.query()).held.map(l => l.name)), who = TRAVEL.mark(person);
        return Object.keys(localStorage).some(k => k.startsWith(HEAD) && k !== own?.key && held.has(k) && get(k)?.who === who && !get(k).told);
      } catch { return false; }
    }
    return { follow, lost, read, forget, elsewhere };
  })();

  /* ---- the strip. Its parts stay in the page and are written only when they changed, so the bar moves and a button keeps the focus ---- */
  const strip = document.createElement('div');
  strip.id = 'up'; strip.hidden = true;
  strip.innerHTML = `<div class="up-go" hidden><span class="up-t"></span><small></small><div class="up-bar" role="progressbar" aria-label="העלאה ופענוח של תעודות" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>
    <div class="up-x" id="up-lost" role="status" hidden></div><div class="up-x" id="up-failed" role="status" hidden></div><div class="up-x" id="up-refused" role="status" hidden></div><div id="up-notes" role="status" hidden></div>`;
  $('told').after(strip);
  const [go_, lostEl, failedEl, refusedEl, notesEl] = strip.children, [textEl, daysEl, bar] = go_.children;
  /* the reason comes after the name, and a name in English does not turn the line around */
  const line = t => { const i = t.lastIndexOf(': '); return i < 0 ? esc(LOCK.veil(t)) : `${fileT(LOCK.veil(t.slice(0, i)))}<span>${esc(t.slice(i + 2))}</span>`; };
  /* one file is told in one line */
  const list = (head, all, buttons) => !all.length ? '' : `${ic('info', 16)}<div><b>${head(all.length)}</b>${all.length === 1 ? `<span class="up-1">${line(all[0])}</span>` : `<ul>${all.map(t => `<li>${line(t)}</li>`).join('')}</ul>`}</div>${buttons}`;
  /* the engine marks where the name of a file begins and ends in its text */
  const noteT = text => LOCK.veil(text).split(/\u2068(.*?)\u2069/).map((t, i) => i % 2 ? fileT(t) : esc(t)).join('');
  const failedT = /לא פוענח/, ended = /^הפענוח( ליום [\d.]+)? הסתיים/;
  /* One day that ended is not named by the engine. The check is for a day of which nothing is missing. */
  function noteHtml(n, near, i) {
    const text = n.day ? n.text.replace(/^הפענוח הסתיים/, `הפענוח ליום ${dshort(n.day)} הסתיים`) : n.text;
    const ok = ended.test(text) && !failedT.test(text) && !(i.failed.length && i.left.some(l => l.day === n.day));
    return `<div class="up-n${ok ? ' ok' : ''}">${ic(ok ? 'check' : 'info', 16)}<span>${noteT(text)}</span>${n.day && n.day !== near ? `<button type="button" class="btn sm" data-act="upopen" data-day="${n.day}" data-id="${esc(n.id)}">לאישור התעודות</button>` : ''}<button type="button" class="ib" data-act="upseen" data-id="${esc(n.id)}" aria-label="סגור את ההודעה">${ic('x', 15)}</button></div>`;
  }
  /* a list with more under its end fades there */
  const fade = () => { for (const u of strip.querySelectorAll('ul')) u.classList.toggle('more', u.scrollTop + u.clientHeight < u.scrollHeight - 2); };
  strip.addEventListener('scroll', fade, true);
  addEventListener('resize', fade);
  const put = (el, html) => { setHtml(el, html); el.hidden = !html; };
  /* How far it is, from the engine's own words: sending is the first half, and reading the second. */
  function part(i) {
    const m = /(\d+) מתוך (\d+)/.exec(i.text);
    return m && +m[2] ? Math.round(((/^מפענח/.test(i.text) ? 50 : 0) + 50 * (m[1] - .5) / m[2])) : null;
  }
  function paint(leaving) {
    if (leaving !== true) LEFT.follow();
    const i = phase === 'ok' ? now() : NONE, on = phase === 'ok' && busy(), at = document.activeElement, had = strip.contains(at);
    go_.hidden = !on;
    if (on) {
      const p = part(i), text = i.text || 'מכין את הקבצים…', days = i.days.length > 2 ? `ל-${i.days.length} ימים` : i.days.map(toDay).join(' ו');
      /* the engine's advice («אפשר לסגור את הדף») comes after the day: beside it, it would be about the day */
      const [head, ...tail] = text.split(' · '), rest = [days, ...tail].filter(Boolean).map(t => '· ' + t).join(' ');
      if (textEl.textContent !== head) textEl.textContent = head;
      if (daysEl.textContent !== rest) daysEl.textContent = rest;
      bar.classList.toggle('any', p === null);
      bar.firstElementChild.style.width = p === null ? '' : p + '%';
      if (p === null) bar.removeAttribute('aria-valuenow'); else bar.setAttribute('aria-valuenow', p);
      bar.setAttribute('aria-valuetext', text);
    }
    put(lostEl, phase === 'ok' && LEFT.lost().length ? `${ic('info', 16)}<div>${LEFT.lost().map(t => `<div>${esc(t)}</div>`).join('')}</div><button type="button" class="lnk" data-act="uplost">הבנתי</button>` : '');
    put(failedEl, list(n => n === 1 ? 'קובץ אחד לא הועלה' : n + ' קבצים לא הועלו', i.failed, '<button type="button" class="btn sm" data-act="upagain">נסה שוב</button><button type="button" class="lnk" data-act="updrop">הסר</button>'));
    put(refusedEl, list(n => n === 1 ? 'קובץ אחד לא נוסף' : n + ' קבצים לא נוספו', phase === 'ok' ? refused : [], '<button type="button" class="lnk" data-act="uprefused">הבנתי</button>'));
    /* news about the day whose approval is open needs no way there, and neither does a day that shows «לאישור» in itself */
    const here = phase === 'ok' && route() === 'certs' ? certsDay() : 0, near = here || (phase === 'ok' && route() === 'day' && document.querySelector('#dp-b>.wait')?.offsetParent ? U.day : 0);
    if (opened && here === opened.day && !LOCK.on()) { const { ids } = opened; opened = null; queueMicrotask(() => seen(ids)); }
    put(notesEl, i.notes.map(n => noteHtml(n, near, i)).join(''));
    strip.hidden = [...strip.children].every(e => e.hidden);
    fade();
    /* the empty place of a day says when its files are on the way, and the day is drawn only when it changes itself */
    const big = document.querySelector('#dpanel .upz.big');
    if (!big || phase !== 'ok' || route() !== 'day' || !!big.dataset.coming === coming(U.day)) stale = null;
    else if (stale !== big) { stale = big; queueMicrotask(repaint); }   /* once: the day may take a moment to be drawn */
    if (had && (!at.isConnected || !at.offsetParent)) (strip.querySelector('button:not([hidden] *)') ?? $('view')).focus({ preventScroll: true });
  }
  function opening(day) { const ids = now().notes.filter(n => n.day === day).map(n => n.id); if (ids.length) opened = { day, ids }; }
  const seen = ids => act('intakeSeen', { ids });
  Object.assign(ACT, {
    upagain: () => act('certUploadRetry', {}),
    updrop: () => act('certUploadDrop', {}),
    uplost: () => { LEFT.read(); paint(); },
    uprefused: () => { refused = []; paint(); },
    upseen: b => seen([b.dataset.id]),
    /* it was seen when the approval really opened: with something typed the mover may choose to stay */
    upopen: b => { opened = { day: +b.dataset.day, ids: [b.dataset.id] }; go('certs-' + b.dataset.day); },
  });
  /* files that were not sent yet are nowhere else */
  addEventListener('beforeunload', e => { if (S.intake?.uploading || taking > 0) e.preventDefault(); });

  return { zone, coming, left, opening, paint, text: () => now().text, uploading: () => !!S.intake?.uploading || taking > 0, elsewhere: LEFT.elsewhere, forget(gaveUp) { LEFT.forget(gaveUp); visit++; taking = 0; refused = []; opened = going = null; field.value = ''; show(null); paint(true); } };
})();
