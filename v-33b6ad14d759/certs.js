'use strict';
/* ---------- the certificates of one day that wait for approval ----------
   The list, the picture and the fields stand side by side. What the certificates say, what is asked about each and what
   may be approved together is the engine's (ENGINE.certs). Here is only what the mover typed until it is approved.
   The address of the screen is #certs-20261228: a day and nothing else. */

Object.assign(IC, {
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 16.5h4"/>',
  turn: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 3v4.5h-4.5"/>',
  open: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
});

/* ---- the files. An address of a file is good for ten minutes, so an older one is asked for again ---- */
const PAPERS = (() => {
  let have = new Map();
  return {
    get(id, fresh) {
      const was = have.get(id);
      if (was && !fresh && Date.now() - was.at < 9 * 6e4) return was.file;
      const file = (async () => { try { return await ENGINE.certFile(id); } catch (e) { console.error(e); return { ok: false }; } })();
      have.set(id, { at: Date.now(), file });
      file.then(r => { if (!r.ok && have.get(id)?.file === file) have.delete(id); });
      return file;
    },
    forget() { have = new Map(); },
  };
})();

/* ---- one paper that is looked at: zoom, turn, drag, and its pages ---- */
function paperView(el) {
  let id = '', at = '', file = null, turn = 0, k = 1, x = 0, y = 0, fit = true, asked = 0;
  el.innerHTML = `<div class="pv-s" tabindex="0"></div><div class="pv-b"><div class="seg" role="group" aria-label="עמודים" hidden></div><div class="mctl" hidden></div><a class="btn" target="_blank" rel="noopener" hidden>${ic('open', 16)}פתח בלשונית חדשה</a></div>`;
  const stage = el.firstElementChild, [tabs, ctl, link] = el.lastElementChild.children;
  ctl.innerHTML = [['plus', 'התקרב'], ['minus', 'התרחק'], ['fit', 'הצג את כל העמוד'], ['turn', 'סובב']].map(([i, label]) => `<button type="button" data-do="${i}" aria-label="${label}" title="${label}">${ic(i, 17)}</button>`).join('');
  const img = () => stage.querySelector('img');
  /* On a phone the paper beside the fields fills the width from its top, so that it can be read, and a tap opens it large */
  const strip = () => PHONE.matches && el.id === 'c-view';
  const large = () => paperWindow(id, $('c-h')?.textContent || 'התעודה', undefined, at);
  const whole = () => { const i = img(), [w, h] = turn % 2 ? [i.naturalHeight, i.naturalWidth] : [i.naturalWidth, i.naturalHeight]; return Math.min((stage.clientWidth - 32) / w, (stage.clientHeight - 32) / h); };
  const least = () => strip() ? stage.clientWidth / (turn % 2 ? img().naturalHeight : img().naturalWidth) : whole();
  function place() {
    const i = img();
    if (!i?.naturalWidth || !stage.clientWidth) return;
    if (fit) { k = least(); x = 0; y = strip() ? Math.max(0, ((turn % 2 ? i.naturalWidth : i.naturalHeight) * k - stage.clientHeight) / 2) : 0; }
    const [w, h] = turn % 2 ? [i.naturalHeight, i.naturalWidth] : [i.naturalWidth, i.naturalHeight];
    /* the paper can be pushed until its edge is a little inside, and never out of sight */
    const edge = (size, room) => Math.max(0, (size * k - room) / 2 + 24);
    x = Math.max(-edge(w, stage.clientWidth), Math.min(edge(w, stage.clientWidth), x));
    y = Math.max(-edge(h, stage.clientHeight), Math.min(edge(h, stage.clientHeight), y));
    i.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) rotate(${turn * 90}deg) scale(${k})`;
    stage.classList.toggle('grab', w * k > stage.clientWidth || h * k > stage.clientHeight);
  }
  /* cx, cy: the point that stays under the pointer, from the middle of the stage */
  function zoom(by, cx = 0, cy = 0) {
    if (!img()?.naturalWidth) return;
    const min = least(), to = Math.max(min, Math.min(Math.max(4, min * 4), k * by));
    fit = to === min;
    x = cx - (cx - x) * to / k; y = cy - (cy - y) * to / k; k = to; place();
  }
  const failed = message => { stage.innerHTML = `<div class="hold" role="alert"><p>${esc(message || 'לא ניתן להציג את הקובץ המקורי.')}</p><button type="button" class="btn" data-do="again">נסה שוב</button></div>`; };
  async function load(fresh) {
    const mine = ++asked;
    stage.innerHTML = loadingHtml('התעודה נטענת…'); ctl.hidden = link.hidden = true;
    const r = await PAPERS.get(at, fresh);
    if (mine !== asked || !el.isConnected) return;
    if (r.ok) file = at === id || !file ? r : { ...r, pages: file.pages };
    const pages = file?.pages ?? [];
    tabs.hidden = pages.length < 2;
    tabs.innerHTML = pages.map(p => `<button type="button" data-page="${esc(p.id)}" aria-pressed="${p.id === at || (at === id && p === pages[0])}">${esc(p.label)}</button>`).join('');
    if (!r.ok) return failed(r.message);
    turn = 0; fit = true;
    if (r.type === 'pdf') {
      link.hidden = false;
      /* the browser of a phone shows no such file inside a page, or only its first page */
      if (PHONE.matches) { link.href = r.url; stage.innerHTML = `<div class="hold">${ic('doc', 34)}</div>`; return; }
      stage.innerHTML = '<iframe title="התעודה"></iframe>';
      stage.firstElementChild.src = link.href = r.url;
      return;
    }
    const i = new Image();
    i.alt = 'התעודה'; i.draggable = false;
    i.onload = () => { if (mine !== asked) return; stage.replaceChildren(i); ctl.hidden = false; place(); };
    /* a kind of picture that this browser does not show can still be opened or saved from a tab */
    i.onerror = () => { if (mine !== asked) return; failed(); link.href = r.url; link.hidden = false; };
    i.src = r.url;
  }
  const middle = e => { const r = stage.getBoundingClientRect(), s = r.width / stage.offsetWidth || 1; return [(e.clientX - r.left - r.width / 2) / s, (e.clientY - r.top - r.height / 2) / s, s]; };
  stage.addEventListener('wheel', e => { if (!img()) return; e.preventDefault(); const [cx, cy] = middle(e); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0015)), cx, cy); }, { passive: false });
  /* One finger, or the mouse, pushes the paper. Two enlarge it around the point between them. */
  const down = new Map();
  let from = null, slid = false;
  const grip = () => { const p = [...down.values()], [cx, cy] = p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0]; from = { cx, cy, x, y, gap: p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0 }; };
  stage.onpointerdown = e => { if (!img() || e.button || down.size > 1) return; if (!down.size) slid = false; down.set(e.pointerId, middle(e)); grip(); stage.setPointerCapture(e.pointerId); stage.classList.add('held'); };
  stage.onpointermove = e => {
    if (!down.has(e.pointerId)) return;
    const was = from;
    down.set(e.pointerId, middle(e));
    if (Math.hypot(down.get(e.pointerId)[0] - was.cx, down.get(e.pointerId)[1] - was.cy) > 8 || was.gap) slid = true;
    if (!was.gap) { const [cx, cy] = down.get(e.pointerId); x = was.x + cx - was.cx; y = was.y + cy - was.cy; if (slid && strip()) fit = false; return place(); }
    grip();
    x += from.cx - was.cx; y += from.cy - was.cy; zoom(from.gap / was.gap, from.cx, from.cy); grip();
  };
  stage.onpointerup = stage.onpointercancel = e => { down.delete(e.pointerId); if (down.size) grip(); else { from = null; stage.classList.remove('held'); } };
  stage.ondblclick = e => { if (!img()) return; if (fit) zoom(2.5, ...middle(e)); else { fit = true; place(); } };
  stage.onkeydown = e => {
    if (!img() || e.target !== stage || e.ctrlKey || e.metaKey) return;
    const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (step) { x += step[0]; y += step[1]; place(); } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); else if (e.key === '0') { fit = true; place(); } else return;
    e.preventDefault();
  };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b && strip() && img() && !slid && stage.contains(e.target)) return large();
    if (b?.dataset.page) { at = b.dataset.page; for (const o of tabs.children) o.setAttribute('aria-pressed', o === b); load(); }
    const what = b?.dataset.do;
    if (what === 'plus') zoom(1.4); else if (what === 'minus') zoom(1 / 1.4); else if (what === 'fit') { fit = true; place(); }
    else if (what === 'turn') { turn = (turn + 1) % 4; fit = true; place(); } else if (what === 'again') load(true);
  };
  new ResizeObserver(place).observe(stage);
  return { large, show(to, page) { id = to; at = page || to; file = null; load(); } };
}

/* The same view in a window. It may open over another window, which waits under it. */
function paperWindow(id, title, kind, page) {
  const m = $('modal'), under = m.hidden ? null : m.firstElementChild, click = m.onclick, back = document.activeElement;
  opener ??= openedFrom();
  const box = document.createElement('div');
  box.className = 'dlg cw'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
  box.innerHTML = `<div class="cw-h"><h2>${inkCert(title, kind)}</h2><button type="button" class="ib" data-x="1" aria-label="סגור">${ic('x')}</button></div><div class="pv"></div>`;
  m.replaceChildren(box); m.hidden = false;
  m.onclick = e => {
    if (e.target !== m && !e.target.closest('[data-x]')) return;
    if (!under) return closeModal();
    m.replaceChildren(under); m.onclick = click; back?.focus?.();
  };
  paperView(box.lastElementChild).show(id, page);
  box.querySelector('[data-x]').focus();
}
ACT.viewcert = b => { if (LOCK.on()) return LOCK.ask(() => ACT.viewcert(b)); const x = byId(b.dataset.id); if (x?.certId) paperWindow(x.certId, [who(x), x.cert && 'תעודה ' + x.cert].filter(Boolean).join(' · '), x.kind); };
ACT.paperbig = b => paperWindow(b.dataset.id, b.dataset.title, b.dataset.kind);

const CERTS = (() => {
  const LABEL = { name: 'שם לקוח', addr: 'כתובת', fee: 'סכום «התקבל»', phone: 'טלפון ראשי', cert: 'מספר תעודה', note: 'הערות / כתב יד', co: 'תצוגת היעד' };
  const FIELDS = ['name', 'addr', 'fee', 'phone', 'cert', 'note'];
  const LOOK = 400; /* ms. Nobody read a certificate that came to the screen a moment ago, so a press before that was meant for the one before it */
  const OLD = 14;   /* days. An older paper than this is asked about (rule 3) */
  let day = 0, list = null, failure = '', cur = '', busy = '', view = null, loading = 0, again = false, want = '', shown = '', panelAt = '', nextUp = '', picked = 0, waits = false, moving = false, opened = false, onScreen = '', since = 0, off = '', listed = new Map();
  let drafts = new Map(), spots = new Map(), told = new Set(), added = new Set(), away = new Map();   /* away: what was typed in them waits in another day, the one where they were moved. told: whose printed date was asked about in this visit. added: which of them became stops in it */
  /* On a phone the list and the open certificate are two screens (mobile-windows.css). opened: the certificate is the one
     that is shown. It is a step of the browser's way back, so the phone's own back goes to the list. The address says
     only the day. On a computer it is known too, because a window can become narrow. */
  function turnTo(on) {
    const was = opened;
    opened = on;
    $('view').querySelector('.certp')?.classList.toggle('open', on);
    if (was === on || !PHONE.matches) return;
    if (on) { onScreen = ''; if (!history.state?.cert) history.pushState({ cert: 1 }, ''); } else if (history.state?.cert) history.back();
  }
  addEventListener('popstate', () => {
    if (!PHONE.matches || !opened || !list || location.hash !== '#certs-' + day || history.state?.cert) return;
    /* a window is over it: that goes first, as with Esc */
    if (!$('modal').hidden) { history.pushState({ cert: 1 }, ''); $('modal').click(); return; }
    turnTo(false); $('cr-' + cur)?.focus({ preventScroll: true }); $('cr-' + cur)?.scrollIntoView({ block: 'nearest' });
  });
  const item = id => list?.items.find(c => c.id === id), now = () => item(cur);

  /* the kind of a certificate that waits here or is in the route already, by its file. '' when it is not known */
  const kindOf = id => { const c = item(id); return (c ? !c.askKind && c.kind : id && S.d.find(x => x.certId === id)?.kind) || ''; };
  /* of the certificate that an answer names. A stop that was typed by hand has no file. key: 'cert:…' or 'stop:…' */
  const kindAt = key => { const id = key.slice(key.indexOf(':') + 1); return key.includes(':') && byId(id)?.kind || kindOf(id); };
  const otherKind = q => q.other ? kindAt(q.options[0].key) : '';

  /* ---- what was typed. It is kept for each certificate until it is approved, also when another one is opened ---- */
  const start = c => ({ kind: c.askKind || c.notCert ? '' : c.kind || 'delivery', co: c.co || '', name: c.name || '', addr: c.addr || '', phone: c.phone || '', cert: c.cert || '', fee: c.fee == null ? '' : String(c.fee), note: c.note || '' });
  function draftOf(c) {
    let d = drafts.get(c.id);
    if (!d) drafts.set(c.id, d = { was: start(c), now: start(c) });
    return d.now;
  }
  const changedIn = d => !!d && Object.keys(d.was).some(k => d.was[k].trim() !== d.now[k].trim());
  const typed = () => (list?.items ?? []).filter(c => changedIn(drafts.get(c.id)));
  /* The certificate was read again, or a page joined it: what was not touched takes the new words. While it is read, and
     when nothing came of it, there are no new words. */
  function renew(c) {
    const d = drafts.get(c.id), s = start(c);
    if (!d || c.state === 'reading' || c.state === 'failed' && !FIELDS.some(k => s[k])) return;
    for (const k in s) { if (d.now[k].trim() === d.was[k].trim()) d.now[k] = s[k]; d.was[k] = s[k]; }
  }
  /* A page that was read before its certificate waited here alone, and now it is one of the pages of c. What was typed on it
     goes along, with the screen. A field that was typed in both stays as it is on c, and of a note nothing is lost. */
  function joined(c, old) {
    for (const { id } of c.pages) {
      const o = id !== c.id && !item(id) && old.items.find(x => x.id === id), d = o && drafts.get(id);
      if (!o) continue;
      if (told.has(id) && o.printed === c.printed) told.add(c.id);
      if (cur === id) cur = drawn = c.id;
      drafts.delete(id);
      if (!changedIn(d)) continue;
      const to = draftOf(c), { was } = drafts.get(c.id);
      for (const k in d.now) {
        const mine = d.now[k].trim(), read = d.was[k].trim();
        if (mine === read || /^(kind|co)$/.test(k) && !c.askKind) continue; // the page with the heading says what the certificate is
        if (k === 'note') to.note = read && to.note.includes(read) ? to.note.replace(read, () => mine) : [to.note.trim(), mine].filter(Boolean).join(' | ');
        else if (to[k].trim() === was[k].trim()) to[k] = d.now[k];
      }
    }
    /* The words on the screen are what is given back to the fields once they are drawn, and the caret stays before the same words */
    if (cur === c.id && drafts.has(cur)) for (const k of FIELDS) {
      const el = $('c-' + k), v = draftOf(c)[k];
      if (!el || el.value === v) continue;
      const left = el.value.length - (el.selectionEnd ?? 0);
      el.value = v;
      if (el === document.activeElement) el.setSelectionRange(Math.max(0, v.length - left), Math.max(0, v.length - left));
    }
  }
  const side = (c, d = draftOf(c)) => c.as?.[d.kind === 'transfer' ? 'transfer' : 'customer'] ?? { asks: {}, req: [] };
  const kindOpen = c => !draftOf(c).kind;
  const missing = c => { const d = draftOf(c); return kindOpen(c) ? [] : ['name', 'addr', 'fee', 'phone', 'cert', 'co'].filter(k => side(c).req.includes(k) && !d[k].trim() && (d.kind === 'transfer' ? k !== 'name' && k !== 'phone' && k !== 'addr' : k !== 'co')); };
  const ready = () => (list?.items ?? []).filter(c => c.state === 'ready' && !c.page && !changedIn(drafts.get(c.id)));
  const canApprove = c => c.state !== 'reading' && !c.page && !kindOpen(c) && !missing(c).length;

  /* ---- where an address is on the map, as Google wrote it ---- */
  function spot(addr) {
    const a = addr.trim();
    if (typeof LOCATE === 'undefined' || !a) return Promise.resolve(null);
    if (!spots.has(a)) {
      const s = { at: undefined, p: null };
      s.p = (async () => { try { s.at = await LOCATE.find(a) ?? null; } catch { spots.delete(a); s.at = null; }
        /* no key or no network says nothing about the address: no line, and it is asked again the next time */
        if (!s.at && LOCATE.known && LOCATE.known(a) !== null) spots.delete(a);
        paintSpot(); if (s.at?.not) paint(); return s.at; })();
      spots.set(a, s);
    }
    return spots.get(a).p;
  }
  /* Google answered that it is not there. Without an answer nothing is known of the address. */
  const notOnMap = addr => !LOCATE.known || LOCATE.known(addr) === null;
  /* The approval did not wait for these: the search goes on, and writes the place on the stop. */
  /* Gives those whose stop is not heard of yet: they are asked about once more when the list is here. */
  function searchOn(ids) {
    const stops = ENGINE.snapshot().d.filter(x => ids.includes(x.certId) && !x.done);
    LOCATE.later(stops.filter(x => x.addr && x.lat == null).map(x => ({ id: x.id, day: x.day, addr: x.addr })));
    return ids.filter(id => !stops.some(x => x.certId === id));
  }
  const soonSpot = addr => Promise.race([spot(addr), new Promise(ok => { setTimeout(ok, 1500, null); })]);
  function paintSpot() {
    const el = $('c-spot'), c = now(), s = c && spots.get(draftOf(c).addr.trim());
    if (el) el.textContent = !s || s.at === undefined ? '' : s.at ? s.at.not ? LOCATE.text(s.at) : 'במפה: ' + (s.at.found || draftOf(c).addr) : 'הכתובת לא אותרה במפה.';
    if (el && s?.at && !s.seen && !s.timer && el.offsetParent) s.timer = setTimeout(() => { s.timer = 0; if ($('c-spot')?.offsetParent && spots.get(draftOf(now()).addr.trim()) === s) s.seen = true; }, LOCATE.SEEN);
  }
  /* What was found is saved only after the mover had it before the eyes */
  const wasSeen = addr => !!spots.get(addr.trim())?.seen;

  /* ---- reading the list ---- */
  async function load(next) {
    if (LOCK.on()) return paint();
    if (next) want = next;
    if (loading === day) { again = true; return; }
    const mine = loading = day;
    let r, lost = false;
    try { r = await ENGINE.certs(mine); } catch (e) { console.error(e); r = { ok: false }; }
    if (mine !== day) return;
    loading = 0;
    if (r.locked) return paint();
    if (again) { again = false; return load(); }
    const old = list, at = old ? old.items.findIndex(c => c.id === cur) : 0;
    if (r.ok) {
      failure = '';
      /* of those that were approved before, only the one that was opened from its day (offroute.js) */
      r.items = r.items.filter(c => c.state !== 'off' || c.id === off);
      for (const c of r.items) { const o = old?.items.find(x => x.id === c.id); if (!o || JSON.stringify(o) !== JSON.stringify(c)) renew(c); }
      list = r;
      for (const [id, to] of away) if (to === day || item(id)) away.delete(id);   /* shown again, or no longer there */
      if (old) for (const c of r.items) if (c.pages.length > 1) joined(c, old);
      lost = old && cur && !item(cur) && !busy && !moving && changedIn(drafts.get(cur));
      if (cur && !item(cur) && !busy && !moving) turnTo(false);   /* it went away by itself */
      if (!item(cur)) cur = (item(nextUp) ?? list.items[Math.max(0, at)] ?? list.items.at(-1))?.id ?? '';
      if (item(want)) cur = want;
      want = '';
    } else failure = r.message || LOAD_FAILED;
    paint();
    if (r.ok && lost) say('התעודה שערכת כבר לא מחכה לאישור. היא אושרה, הועברה או נמחקה ממכשיר אחר.');
    if (r.ok) { for (const c of ready()) spot(c.kind === 'transfer' ? '' : c.addr); askDate(); }
  }

  /* ---- the list ---- */
  function rowHtml(c) {
    const d = drafts.get(c.id), s = c.state === 'ready' && c.kind !== 'transfer' && spots.get(c.addr.trim()), near = s?.at?.not ? LOCATE.text(s.at) : '', kind = c.askKind ? '' : c.kind, more = [c.cert && `<span${kind ? ` class="k-${kind}"` : ''}>תעודה ${esc(c.cert)}</span>`, ['order', 'service'].includes(kind) && KIND[kind], c.pages.length > 1 && c.pages.length + ' עמודים'].filter(Boolean).join(' · ');
    return `<div class="srow cr" role="option" id="cr-${esc(c.id)}" data-act="certpick" data-id="${esc(c.id)}" tabindex="${c.id === cur ? 0 : -1}" aria-selected="${c.id === cur}"><div class="sm"><b>${c.name ? esc(c.name) : c.kind === 'transfer' && c.co ? KIND.transfer + ' · ' + CO[c.co] : nameT(c.label)}</b>
      ${c.addr ? `<small>${esc(c.addr)}</small>` : ''}${near ? `<small class="why" data-near="${esc(c.addr.trim())}">${esc(near)}</small>` : ''}${more ? `<small>${more}</small>` : ''}${c.reason && c.state !== 'ready' ? `<small class="why${c.state === 'reading' ? ' calm' : ''}">${esc(c.reason)}</small>` : ''}${changedIn(d) ? '<small class="ed">יש שינוי שלא אושר</small>' : ''}</div></div>`;
  }
  function listHtml() {
    const items = list?.items ?? [], groups = [['בלי שאלות', c => c.state === 'ready'], ['צריך לבדוק', c => c.state === 'check' || c.state === 'failed'], ['בפענוח', c => c.state === 'reading'], ['לא במסלול', c => c.state === 'off']];
    const n = ready().length;
    return `<div class="dp-h"><div class="meta"><button type="button" class="lnk" data-act="day" data-day="${day}">${ic('chevR', 14)}חזרה ליום ${dshort(day)}</button></div><div class="ttl"><h1>אישור תעודות</h1></div><div class="sub">${dlong(day)}</div>${UPLOAD.zone(day, 'side')}</div>
      <div class="dp-b" id="c-list" role="listbox" aria-label="התעודות שמחכות לאישור">${failure && list ? `<div class="wait" role="alert">${ic('info', 16)}<span>${esc(failure)}</span><button type="button" class="lnk" data-act="certagain">נסה שוב</button></div>` : ''}${list?.notice ? `<div class="wait">${ic('info', 16)}<span>${esc(list.notice)}</span></div>` : ''}
        ${groups.map(([title, is]) => { const g = items.filter(is); return g.length ? `<h3 class="cg">${title} (${g.length})</h3>` + g.map(rowHtml).join('') : ''; }).join('')}</div>
      ${n || busy === 'all' ? `<div class="dp-f"><button type="button" class="btn" data-act="certall"${busy ? ' disabled' : ''}>${busy === 'all' && !waits ? 'שומר…' : `אשר הכול (${n})`}</button></div>` : ''}`;
  }

  /* ---- the fields and their questions ---- */
  const HINT = { fee: 'אם הסכום מופיע על התעודה הוא נשמר עד סיום האספקה. אין חובה למלא אותו עכשיו.', cert: 'אם אין מספר על התעודה, אפשר להשאיר ריק.' };
  function fieldHtml(c, k, asks) {
    const d = draftOf(c), q = asks[k], need = side(c).req.includes(k), hint = k === 'fee' || (k === 'cert' && q) ? HINT[k] : '', by = [q && 'q-' + k, hint && 'h-' + k, k === 'addr' && 'c-spot'].filter(Boolean).join(' ');
    const same = ` id="c-${k}" data-f="${k}"${by ? ` aria-describedby="${by}"` : ''} placeholder="${need ? '[חסר]' : 'לא חובה עכשיו'}"${k === 'addr' ? SUGGEST.attrs('full') : ' autocomplete="off"'}`;
    const input = k === 'note' ? `<textarea class="inp" rows="2" dir="auto"${same}>${esc(d.note)}</textarea>`
      : `<input class="inp${q ? ' q' : ''}"${same} value="${esc(d[k])}" ${k === 'name' || k === 'addr' ? 'dir="auto"' : `dir="auto" inputmode="${{ fee: 'decimal', phone: 'tel' }[k] ?? 'text'}"`}>`;
    const nums = k === 'phone' && c.phones?.length > 1 ? `<div class="cn" role="group" aria-label="מספרים שנמצאו בתעודה">${c.phones.map(p => `<button type="button" class="btn sm" data-act="certphone" data-v="${esc(p)}" aria-pressed="${p === d.phone}">${phoneH(p)}</button>`).join('')}</div>` : '';
    return `<div class="cf-i"><label for="c-${k}">${LABEL[k]}</label>${q ? `<p class="cq" id="q-${k}">${esc(q)}</p>` : ''}${input}${nums}${k === 'phone' && need ? `<button type="button" class="lnk" id="c-none" data-act="certnone"${d.phone.trim() ? ' hidden' : ''}>אין טלפון</button>` : ''}${k === 'addr' ? '<span class="hint" id="c-spot" aria-live="polite"></span>' : ''}${hint ? `<span class="hint" id="h-${k}">${hint}</span>` : ''}</div>`;
  }
  const KINDS = Object.keys(KIND);
  const askKind = () => `<div class="cs col">${KINDS.map(k => `<button type="button" class="btn" data-act="certkind" data-v="${k}">${KIND[k]}</button>`).join('')}</div>`;
  const rooms = (d, q) => `<div class="cf-i"><h3 class="ch">לאיזו תצוגה?</h3>${q ? `<p class="cq">${esc(q)}</p>` : ''}<div class="cs col" role="group" aria-label="לאיזו תצוגה?">${KEYS.map(k => `<button type="button" class="btn" data-act="certroom" data-v="${k}" aria-pressed="${d.co === k}"><b>${CO[k]}</b><small>${FORMS.ROOM[k].addr}</small></button>`).join('')}</div></div>`;
  const note = (text, more = '') => `<div class="wait cnote">${ic('info', 16)}<span>${esc(text)}</span>${more}</div>`;
  const REREAD = ['certread', 'פענח מחדש', 'קורא את הקובץ שוב. מה שכתבת כאן נשאר.'];
  const moreHtml = list => list.length ? `<div class="cmore">${list.map(([act, label, hint]) => `<div><button type="button" class="lnk${act === 'certdel' ? ' red' : ''}" data-act="${act}">${label}</button>${hint ? `<span class="hint">${hint}</span>` : ''}</div>`).join('')}</div>` : '';
  function panelHtml(c) {
    const d = draftOf(c);
    if (c.state === 'reading') return loadingHtml('התעודה עוד בפענוח. אפשר להמשיך לתעודות האחרות.');
    /* whose page it is comes before the fields: joined to another certificate, they are not needed */
    if (c.page) return `<div class="form cask"><h2 class="ch">${inkCert(c.page.title, otherKind(c.page))}</h2><p class="hint">${inkCert(c.page.text, otherKind(c.page))}</p>
      ${c.page.other?.pages?.length ? `<button type="button" class="cth" data-act="paperbig" data-id="${esc(c.page.other.pages[0].id)}" data-title="${esc(c.page.other.label)}" data-kind="${otherKind(c.page)}"><span data-thumb="${esc(c.page.other.pages[0].id)}">${ic('doc', 28)}</span><small>${inkCert(c.page.other.label, otherKind(c.page))}</small></button>` : ''}
      <div class="cs col">${c.page.options.map((o, i) => `<button type="button" class="btn${i ? '' : ' pri'}" data-act="certpage" data-v="${esc(o.key)}">${esc(o.label)}</button>`).join('')}</div>
      ${c.notCert ? note('הקובץ לא נראה כמו תעודת משלוח או העברה בין מחסנים.') + '<div class="cs col"><button type="button" class="btn dng" data-act="certdel">מחק את הקובץ</button></div>'
        : moreHtml([REREAD, ['certmove', 'העבר ליום אחר', ''], ['certdel', 'מחק את הקובץ', '']])}</div>`;
    const open = !d.kind, tr = d.kind === 'transfer', asks = open ? {} : side(c).asks, keys = open ? [] : FIELDS.filter(k => !tr || !['name', 'addr', 'phone'].includes(k));
    const first = keys.filter(k => asks[k]), n = first.length + (tr && asks.co ? 1 : 0), more = [];
    if (c.mayJoin) more.push(['certjoin', 'צרף לתעודה אחרת', 'אם זה עמוד נוסף של תעודה מהיום הזה']);
    if (c.pages.some(p => p.split)) more.push(['certsplit', 'הפרד עמוד', 'אם צורף עמוד שלא שייך לתעודה']);
    if (c.state !== 'failed') more.push(REREAD);   /* one that failed has «נסה שוב» */
    if (!c.printed) more.push(['certmove', 'העבר ליום אחר', '']);   /* the note of the printed date has the same button */
    if (!c.notCert || !open) more.push(['certdel', 'מחק את הקובץ', '']);
    return `<div class="form">
      ${c.state === 'failed' ? note(c.reason || 'התעודה לא פוענחה', '<button type="button" class="lnk" data-act="certread">נסה שוב</button>') : ''}
      ${c.state === 'off' ? note(c.reason) : ''}${c.again ? note(c.again) : ''}
      ${c.notCert && open ? note('הקובץ לא נראה כמו תעודת משלוח או העברה בין מחסנים.') : ''}
      ${c.printed ? note(`הודפסה ב-${printedT(c.printed)}`, '<button type="button" class="lnk" data-act="certdate">העבר ליום אחר</button>') : ''}
      ${open ? `<div class="cf-i"><h2 class="ch">${c.notCert ? 'אם זו כן תעודה, בחר סוג' : 'איזה סוג תעודה זו?'}</h2>${c.notCert ? '' : '<p class="cq">לא ברור אם זה משלוח ללקוח או העברה בין מחסנים.</p>'}${askKind()}</div>`
        : `<div class="cf-i"><label for="c-kind">סוג התעודה</label><select class="inp" id="c-kind">${KINDS.map(k => `<option value="${k}"${k === d.kind ? ' selected' : ''}>${KIND[k]}</option>`).join('')}</select></div>`}
      ${tr ? rooms(d, asks.co) : ''}
      ${first.length ? `<h3 class="ch">${n === 1 ? 'דבר אחד לבדיקה מול התעודה' : n + ' דברים לבדיקה מול התעודה'}</h3>` + first.map(k => fieldHtml(c, k, asks)).join('') + '<h3 class="ch sep">שאר הפרטים</h3>' : ''}
      ${keys.filter(k => !asks[k]).map(k => fieldHtml(c, k, asks)).join('')}
      ${moreHtml(more)}</div>`;
  }
  function footHtml(c) {
    if (c.state === 'reading' || c.page) return '';
    const miss = missing(c), more = list.items.length > 1, bad = c.notCert && kindOpen(c), wait = busy === c.id && !waits;
    return `${miss.length ? `<p class="cmiss">חסר: ${miss.map(k => LABEL[k]).join(', ')}</p>` : ''}<div class="dp-f">${bad ? `<button type="button" class="btn pri red" data-act="certdel"${busy ? ' disabled' : ''}>${wait ? 'רגע…' : 'מחק את הקובץ'}</button>`
      : `<button type="button" class="btn pri" data-act="certok" title="Ctrl+Enter"${busy ? ' disabled' : ''} aria-disabled="${!canApprove(c)}">${wait ? 'שומר…' : more ? 'אשר ועבור לבאה' : 'אשר והוסף למסלול'}</button>`}${more ? '<button type="button" class="btn" data-act="certskip">דלג לתעודה הבאה</button>' : ''}</div>`;
  }
  const printedT = d => dshort(d) + (dayY(d) === dayY(day) ? '' : '.' + dayY(d));

  /* ---- drawing. The picture is drawn only when the certificate or its pages changed, and the fields only when what
     the engine says about them did, so nothing that is typed or looked at moves ---- */
  function shell() {
    if (!list) return failure ? failedHtml(failure, 'certagain') : loadingHtml('התעודות נטענות…');
    if (!list.items.length && UPLOAD.coming(day)) return loadingHtml('התעודות בדרך. כל אחת תופיע כאן כשהיא עולה.');
    if (!list.items.length) return `<div class="hold"><p><b>${UPLOAD.left(day) ? 'יש קבצים של היום הזה שעוד לא הועלו</b><br>לחץ «נסה שוב» למעלה.' : 'אין תעודות שמחכות לאישור</b><br>כל התעודות של היום הזה נבדקו.'}</p>${news() ? `<p class="cnew">${news() === 1 ? 'נוספה עצירה' : 'נוספו עצירות'} ליום הזה. כדאי לסדר מסלול${asksGoogle(day) ? ' ולחשב זמנים' : ''}.</p>` : ''}<button type="button" class="btn pri" data-act="day" data-day="${day}">${news() ? 'פתח את תכנון היום' : `חזרה ליום ${dshort(day)}`}</button>${UPLOAD.zone(day, 'row')}</div>`;
    return `<div class="certp${opened ? ' open' : ''}"><section class="dpanel cl" id="c-side" aria-label="תעודות"></section><section class="pv" id="c-view" aria-label="התעודה המקורית"></section><section class="dpanel cf" aria-label="פרטי התעודה">${PHONE.matches ? `<button type="button" class="ib cback" data-act="certlist" aria-label="חזרה לרשימה">${ic('chevR', 22)}</button>` : ''}<h2 class="cf-h" id="c-h" tabindex="-1"></h2><div class="dp-b" id="c-form"></div><div id="c-foot"></div></section></div>`;
  }
  function draw() {
    /* a certificate is a picture with its sum on it. What was typed stays in drafts, and comes back with the screen */
    if (LOCK.on()) { if (shown !== 'lock') { $('view').innerHTML = LOCK.panel(`על התעודות של יום ${dshort(day)} מופיעים סכומים, ולכן הן מוצגות רק אחרי הסיסמה.${typed().length ? ' מה שכתבת מחכה.' : ''}`); shown = 'lock'; panelAt = ''; view = null; } return; }
    const v = $('view'), c = now(), kind = !list ? 'none' + failure : list.items.length ? 'list' : UPLOAD.coming(day) ? 'coming' : 'empty' + news() + UPLOAD.left(day), look = kind + PHONE.matches;
    if (shown !== look || (kind === 'list' && !$('c-side'))) { v.innerHTML = shell(); shown = look; panelAt = ''; view = null;
      /* the list changes its height when the assistant opens, and the open certificate stays in sight */
      if (kind === 'list') new ResizeObserver(() => $('cr-' + cur)?.scrollIntoView({ block: 'nearest' })).observe($('c-side')); }
    if (kind !== 'list') return;
    const down = $('c-list')?.scrollTop ?? 0;
    setHtml($('c-side'), listHtml());
    $('c-list').scrollTop = down;
    $('c-h').className = 'cf-h ' + (c.cert && !c.page && !c.askKind && c.kind ? 'k-' + c.kind : '');
    setHtml($('c-h'), c.page ? nameT(c.label) : c.cert ? 'תעודה ' + esc(c.cert) : c.kind === 'transfer' ? KIND.transfer : c.state === 'ready' || c.state === 'check' && !c.notCert ? 'תעודה בלי מספר' : nameT(c.label));
    const pic = c.id + '|' + c.pages.map(p => p.id).join();
    view ??= paperView($('c-view'));
    if (view.at !== pic) { view.at = pic; view.show(c.id); }
    const d = draftOf(c), sig = JSON.stringify([c, d.kind, d.co]), said = JSON.stringify(c), t = performance.now();
    if (onScreen !== said) { onScreen = said; since = t; }
    const can = new Set(ready().map(x => x.id));
    for (const id of listed.keys()) if (!can.has(id)) listed.delete(id);
    for (const id of can) if (!listed.has(id)) listed.set(id, t);
    if (panelAt !== sig) {
      const top = panelAt.startsWith(`[{"id":${JSON.stringify(c.id)}`) ? $('c-form').scrollTop : 0;
      $('c-form').innerHTML = panelHtml(c); panelAt = sig; $('c-form').scrollTop = top;
      thumbs($('c-form'));
      if (!kindOpen(c) && d.kind !== 'transfer') { spot(d.addr); paintSpot(); }
    }
    setHtml($('c-foot'), footHtml(c));
  }
  let drawn = '';
  function paint() {
    if (route() !== 'certs' || phase !== 'ok') return;
    if (held || dragged) { owed = true; return; }
    /* text goes back to the same field only when it is the same certificate */
    const same = drawn === cur; drawn = cur;
    if (same) keep(draw, true); else draw();
    watchQuestions();
  }
  /* a small picture of another certificate, to compare with */
  function thumbs(box) {
    for (const s of box.querySelectorAll('[data-thumb]')) PAPERS.get(s.dataset.thumb).then(r => {
      if (!r.ok || r.type === 'pdf' || !s.isConnected) return;
      const i = new Image(); i.alt = ''; i.onload = () => s.replaceChildren(i); i.src = r.url;
    });
  }
  /* the cursor goes to what is asked first, and otherwise only to the head: Enter there approves nothing by mistake */
  function focusPanel() {
    const c = now();
    if (!c || !$('c-form')) return $('view').focus();
    /* a field on a phone would bring up the keyboard over what has to be read first */
    (!PHONE.matches && !c.page && !kindOpen(c) && $('c-form').querySelector('.inp.q') || $('c-h')).focus({ preventScroll: true });
    $('cr-' + c.id)?.scrollIntoView({ block: 'nearest' });
  }
  function pick(id, focus) { if (item(id)) { if (cur !== id) picked++; cur = id; turnTo(true); paint(); paintSpot(); if (focus === 'row' && !PHONE.matches) $('cr-' + id)?.focus(); else if (focus) focusPanel(); } }
  /* in the order of the list as it is shown */
  const order = () => [...document.querySelectorAll('.cr')].map(r => r.dataset.id);
  const after = id => { const all = order(), i = all.indexOf(id); return all.slice(i + 1).concat(all.slice(0, Math.max(0, i))).find(x => item(x)?.state !== 'reading' && x !== id) ?? ''; };

  /* ---- commands ---- */
  /* Sends a command, and again with the answer when the engine asks something first. */
  async function send(name, args, done, asking = askPlain) {
    for (let a = args; ;) {
      const r = await act(name, a, typeof done === 'string' ? done : done(a.answer), false);
      if (r.ok || !r.ask) return r;
      waits = true; paint();   /* nothing is being saved while there is a question */
      const key = await asking(r.ask);
      waits = false; paint();
      if (key === null || key === 'fix') return { ok: false, fix: key === 'fix' };
      a = { ...args, answer: key };
    }
  }
  const askPlain = q => new Promise(ok => ask(q.title, q.text, [...q.options.map(o => [o.label, o.note, () => ok(o.key), kindAt(o.key)]), ['ביטול', '', () => ok(null)]]));
  /* the number is on that day already: both papers are in the question, and a press makes one large */
  const askTwo = c => q => {
    const p = askPlain(q), x = q.stop && byId(q.stop);
    /* or the certificate that this one may be a page of */
    const pair = [[c.pages[0]?.id, 'התעודה החדשה'], x ? [x.certId, 'התעודה שכבר במסלול'] : [q.other?.pages[0]?.id, q.other?.label, otherKind(q)]].filter(([id]) => id);
    if (x || q.other) {
      const box = document.createElement('div');
      box.className = 'cpair';
      box.innerHTML = pair.map(([id, title, kind = '']) => `<button type="button" class="cth" data-act="paperbig" data-id="${esc(id)}" data-title="${esc(title)}" data-kind="${kind}"><span data-thumb="${esc(id)}">${ic('doc', 28)}</span><small>${inkCert(title, kind)}</small></button>`).join('');
      $('modal').querySelector('.opts').before(box); thumbs(box);
    }
    return p;
  };
  /* Nothing else is sent until the list without what was done is here, so that a second press does not send it twice.
     next: the certificate that opens then. The engine tells of the change before the answer is here, so the list may
     lose the open one earlier, and only a press says that another one was wanted (picked). */
  async function during(id, work, next = '') {
    if (busy) return;
    busy = id; nextUp = next;
    const was = picked;
    let r;
    paint();
    try { r = await work(); if (r?.ok) { PAPERS.forget(); await reload(picked === was ? next : ''); } } finally { busy = nextUp = ''; paint(); }
    if (r?.ok && picked === was && !next) turnTo(false);
    if (r?.ok && picked === was) focusPanel();
    /* the button was off while it was saved, and lost the focus */
    else if (document.activeElement === document.body && $('modal').hidden) $('c-foot')?.querySelector('button')?.focus();
    return r;
  }
  /* Runs a command on the open certificate, and opens the next one when this one left the list */
  const onThis = (name, args, done, leaves = true) => { const c = now(); return during(c.id, () => send(name, args, done), leaves ? after(c.id) : c.id); };
  const reload = async next => { await load(next); while (loading) await new Promise(ok => { setTimeout(ok, 20); }); };
  const stop = (k, text) => { say(text); const el = k === 'co' || k === 'kind' ? $('c-form').querySelector(`[data-act=cert${k === 'co' ? 'room' : 'kind'}]`) : $('c-' + k); el?.focus(); return null; };
  /* What will be sent, or null with the cursor where something is not clear. The words are the app's. */
  function collect(c) {
    const d = draftOf(c), miss = missing(c), out = { id: c.id, kind: d.kind, co: '', name: '', addr: '', phone: '', cert: d.cert.trim(), fee: null, note: d.note.trim() };
    if (!d.kind) return stop('kind', 'לא ברור אם זו תעודת משלוח או העברה בין מחסנים. בחר סוג.');
    if (d.kind === 'transfer') { if (!d.co) return stop('co', 'לא ברור לאיזו תצוגה ההעברה. בחר אחת משלוש התצוגות.'); out.co = d.co; }
    if (miss.length) return stop(miss[0], 'חסר: ' + miss.map(k => LABEL[k]).join(', '));
    const fee = d.fee.trim() ? FORMS.feeOf(d.fee) : undefined;
    if (d.kind !== 'transfer') {
      const phone = FORMS.phoneOf(d.phone.trim());
      if (phone === null) return stop('phone', 'הטלפון לא תקין. בדוק אותו מול התעודה ותקן. אם אין טלפון, כתוב «אין».');
      Object.assign(out, { name: d.name.trim(), addr: d.addr.trim(), phone: phone || 'אין' });
    }
    if (fee === null) return stop('fee', 'הסכום לא ברור. כתוב סכום אחד, לדוגמה 450. אם אין סכום על התעודה, השאר את השדה ריק.');
    return { ...out, fee: fee ?? null };
  }
  /* Stops that were added here and are still in the day, which can still be planned: its order and its hours are not up to date. */
  const news = () => isPlan(day) ? dayStops(day).filter(x => !x.done && added.has(x.certId)).length : 0;
  /* what became of it goes by the answer about the number */
  const ADDED = 'תעודה אחת נוספה למסלול.';
  const DONE = answer => ({ skip: 'התעודה החדשה נמחקה.', page: 'העמוד צורף לתעודה.', replace: 'התעודה החדשה החליפה את הקיימת.', sure: 'התעודה החדשה החליפה את הקיימת.' })[answer?.includes(':') ? 'page' : answer] ?? ADDED;
  const tooSoon = t => performance.now() - t < LOOK;
  /* On a phone the fields are longer than the screen, and the button under them is always there. A question that was not on
     the screen yet is shown first, and the next press approves. */
  const asked = new Set(), eyes = new IntersectionObserver(all => { for (const e of all) if (e.isIntersecting) asked.add(e.target.dataset.q); }, { threshold: .6 });
  function watchQuestions() {
    eyes.disconnect();
    if (PHONE.matches && opened) for (const q of $('c-form')?.querySelectorAll('.cq') ?? []) { q.dataset.q = cur + q.textContent; eyes.observe(q); }
  }
  function unasked() {
    const q = PHONE.matches && [...$('c-form').querySelectorAll('.cq')].find(q => q.offsetParent && !asked.has(cur + q.textContent));
    if (!q) return false;
    q.scrollIntoView({ block: 'center' }); say('יש עוד שאלה לבדוק לפני האישור.');
    return true;
  }
  async function approve(looked) {
    const c = now();
    if (LOCK.on()) return LOCK.ask();
    if (!c || busy || !looked && tooSoon(since) || c.state === 'reading' || !$('modal').hidden) return;
    if (unasked()) return;
    if (c.page) return say('קודם צריך לענות לאיזו תעודה העמוד שייך.');
    const args = collect(c);
    if (!args || (c.printed && !told.has(c.id) && askDate(null, true, () => {
      /* the press was on this certificate, and it goes on when only the date was answered */
      const n = now(), same = x => JSON.stringify({ ...x, printed: null });
      if (n && same(n) === same(c)) approve(true);
    }))) return;
    const seen = args.addr && wasSeen(args.addr);
    let goOn = [];
    const r = await during(c.id, async () => {
      const at = args.addr && await soonSpot(args.addr), lost = args.addr && !at && notOnMap(args.addr);
      if (at && !seen) { say(LOCATE.again(at, list.items.length > 1 ? 'אשר ועבור לבאה' : 'אשר והוסף למסלול')); return { ok: false }; }
      let word;
      const r = await send('certApprove', { ...args, ...at && { lat: at.lat, lon: at.lon }, ...lost && { notOnMap: true } }, answer => word = DONE(answer), askTwo(c));
      if (r.ok && word === ADDED) added.add(c.id);
      if (r.ok && args.addr && !at && !lost) goOn = searchOn([c.id]);
      return r;
    }, after(c.id));
    searchOn(goOn);
    if (r?.fix && cur === c.id) { $('c-cert').focus(); $('c-cert').select(); }
  }
  async function approveAll() {
    const all = ready().filter(c => !tooSoon(listed.get(c.id)));
    if (!all.length || busy || askDate(null, true, approveAll)) return;
    /* an address that was found exactly is what is written in the row. Of another one the row says what was found, and
       a place that nobody could have read there is not saved */
    const read = new Set([...document.querySelectorAll('[data-near]')].map(e => e.dataset.near));
    let goOn = [];
    /* the open one is among them: the first that has to be checked opens next, and not the one that takes its place in the list */
    const next = all.some(c => c.id === cur) && order().find(id => item(id).state !== 'reading' && !all.some(c => c.id === id)) || '';
    await during('all', async () => {
      const at = await Promise.all(all.map(c => c.kind === 'transfer' ? null : soonSpot(c.addr))), points = {}, lost = [], open = [];
      all.forEach((c, i) => {
        if (at[i] && (!at[i].not || read.has(c.addr.trim()))) points[c.id] = [at[i].lat, at[i].lon];
        else if (c.kind !== 'transfer') (at[i] || notOnMap(c.addr) ? lost : open).push(c.id);
      });
      const r = await send('certApproveAll', { day, ids: all.map(c => c.id), points, ...lost.length && { notOnMap: lost } }, all.length === 1 ? ADDED : all.length + ' תעודות נוספו למסלול.');
      if (r.ok) { for (const c of all) added.add(c.id); goOn = searchOn(open); }
      return r;
    }, next);
    searchOn(goOn);
  }
  const choose = () => new Promise(ok => {
    const c = now(), to = list.targets.filter(t => t.certId !== c.id);
    if (!to.length) { say('אין ביום הזה תעודה אחרת לצרף אליה.'); return ok(null); }
    ask('לאיזו תעודה העמוד שייך?', '', [...to.map(t => [t.label, t.detail, () => ok(t.key), kindAt(t.key)]), ['ביטול', '', () => ok(null)]]);
  });
  async function page(key) {
    if (tooSoon(since)) return;
    const c = now(), option = key === 'choose' ? await choose() : key;
    if (!option || cur !== c.id) return;
    await onThis('certPage', { id: c.id, option }, option === 'apart' ? '' : 'העמוד צורף לתעודה.', option !== 'apart');
  }

  /* ---- the printed date: one question about all of them, once in a visit. True: it is asked now.
     then: the press that waits for the answer. It goes on when they stay, and not when some of them move ---- */
  function askDate(only, must, then) {
    const odd = only ? [only] : (list?.items ?? []).filter(c => c.printed && !told.has(c.id));
    if (!odd.length || !$('modal').hidden || busy || route() !== 'certs') return false;
    /* while others are still read it waits, so that there is one question */
    if (!only && !must && list.items.some(c => c.state === 'reading')) return false;
    odd.forEach(c => told.add(c.id));
    /* the one that the question is about is the one behind it, so that its picture can be looked at */
    if (!odd.some(c => c.id === cur)) { cur = odd[0].id; paint(); $('cr-' + cur)?.scrollIntoView({ block: 'nearest' }); }
    const one = odd.length === 1, dates = [...new Set(odd.map(c => c.printed))], late = dates.map(d => dayDiff(day, d) < 0), it = one ? 'היא הודפסה' : 'הן הודפסו', on = dates.length === 1 ? ` ב-${printedT(dates[0])},` : '';
    const text = new Set(late).size > 1 ? 'תאריך ההדפסה שלהן לא מתאים ליום שפתחת ביומן.' : late[0] ? `${it}${on} אחרי היום שפתחת ביומן.`
      : dates.length === 1 ? `${it}${on} ${dayDiff(day, dates[0])} יום לפני היום שפתחת ביומן.` : `${it} יותר מ-${OLD} יום לפני היום שפתחת ביומן.`;
    const f = FORMS.win((one ? 'התעודה הזו' : 'התעודות האלה') + ` ליום ${dshort(day)}?`, `<p class="hint cd-t">${text}</p><div class="df-list" role="group" aria-label="אילו תעודות">${odd.map(c => `<label class="df-row"><input type="checkbox" value="${esc(c.id)}" checked${one ? ' hidden' : ''}><span><b>${esc(c.name || c.label)}</b><small>${[c.cert && 'תעודה ' + esc(c.cert), 'הודפסה ' + printedT(c.printed)].filter(Boolean).join(' · ')}</small></span></label>`).join('')}</div>`,
      `השאר ב-${dshort(day)}`, async () => { const r = await askThen('certMove', { ids: odd.map(c => c.id), to: day }); if (r.ok) { if (then) reload().then(() => setTimeout(then)); else load(); } return r.ok; });
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.textContent = 'העבר ליום אחר';
    f.querySelector('[data-x]').replaceWith(b);
    f.querySelector('.btn.pri').focus();
    f.onchange = () => { b.disabled = !f.querySelector(':checked'); };
    b.onclick = () => { const ids = [...f.querySelectorAll(':checked')].map(i => i.value); closeModal(); moveTo(ids, odd.map(c => c.id).filter(id => !ids.includes(id))); };
    return true;
  }
  function moveTo(ids, stay) {
    /* a later day that is printed on all of them is the first guess */
    const from = day, printed = [...new Set(ids.map(id => item(id)?.printed))], guess = printed.length === 1 && printed[0] > day ? printed[0] : 0;
    const edited = () => ids.filter(id => changedIn(drafts.get(id))), keeps = edited().length === 1 ? 'מה ששינית ועוד לא אושר עובר עם התעודה, ומחכה שם לאישור.' : 'מה ששינית ועוד לא אושר עובר עם התעודות, ומחכה שם לאישור.';
    const f = FORMS.win(ids.length === 1 ? 'לאיזה יום להעביר את התעודה?' : `לאיזה יום להעביר ${ids.length} תעודות?`, FORMS.DAYS + (edited().length ? `<p class="hint">${keeps}</p>` : ''), 'העבר', async () => {
      const to = await days.chosen();
      if (!to) return false;
      moving = true;
      try {
        const r = await askThen('certMove', { ids, to }, `${ids.length === 1 ? 'תעודה אחת עברה' : ids.length + ' תעודות עברו'} מ-${dshort(from)} ליום ${dshort(to)}.`);
        if (!r.ok) return false;
        for (const id of edited()) away.set(id, to);
        if (stay.length) await ENGINE.run('certMove', { ids: stay, to: from });
        if (day !== from) return true;
        await reload();
        /* the approval goes on where they are now */
        if (list && !list.items.length) go('certs-' + to);
        return true;
      } finally { moving = false; }
    });
    const [least, most] = FORMS.appDays(day), days = FORMS.dayPicker(f, day, least, guess, most);
    days.start();
  }

  /* ---- leaving with something typed ---- */
  function leaving(then) {
    const n = here() ? typed().length : 0;
    if (!n) return then();
    ask('לצאת בלי לשמור?', n === 1 ? 'מה ששינית בתעודה אחת יימחק. כדי לשמור, אשר את התעודה.' : `מה ששינית ב-${n} תעודות יימחק. כדי לשמור, אשר את התעודות.`,
      [['צא בלי לשמור', '', () => { for (const c of typed()) drafts.delete(c.id); then(); }], ['המשך לערוך', '', () => { U.day = day; }]]);
    stayFirst();
  }
  const here = () => day && phase === 'ok' && lastRoute === 'certs';
  /* Runs before the page is drawn again. The address goes back until there is an answer. */
  addEventListener('hashchange', e => {
    const to = location.hash, own = '#certs-' + day;
    if (!here() || to === own || !typed().length) return;
    e.stopImmediatePropagation();
    history.replaceState(null, '', own);
    const want = { ...U };
    leaving(() => { Object.assign(U, want); location.hash = to; });
  });
  addEventListener('beforeunload', e => { if (here() && typed().length || away.size) e.preventDefault(); });

  /* ---- typing, and the keys ---- */
  document.addEventListener('input', e => {
    const k = e.target.dataset?.f, c = now();
    if (!k || !c || route() !== 'certs') return;
    draftOf(c)[k] = e.target.value;
    opened = true;
    touched(k);
  });
  function touched(k) {
    const c = now(), d = draftOf(c);
    if (k === 'phone') { if ($('c-none')) $('c-none').hidden = !!d.phone.trim(); for (const b of document.querySelectorAll('.cn button')) b.setAttribute('aria-pressed', b.dataset.v === d.phone); }
    if (k === 'addr') paintSpot();   /* what was found belongs to the address before */
    setHtml($('c-foot'), footHtml(c));
    const html = listHtml();
    if ($('c-side')._html !== html) keep(() => setHtml($('c-side'), html), true);
  }
  const put = (k, v) => { const el = $('c-' + k), c = now(); if (el) el.value = v; draftOf(c)[k] = v; touched(k); };
  document.addEventListener('change', e => {
    const c = now();
    if (route() !== 'certs' || !c) return;
    if (e.target.id === 'c-addr') spot(e.target.value);
    if (e.target.id === 'c-kind') { draftOf(c).kind = e.target.value; paint(); }
  });
  document.addEventListener('keydown', e => {
    if (typeof route === 'undefined' || route() !== 'certs' || phase !== 'ok' || !$('modal').hidden || e.target.closest?.('#top,#ai,#side')) return;
    /* Enter that is still held down from the certificate before does not approve this one */
    if (e.key === 'Enter' && e.repeat && e.target.localName !== 'textarea') return e.preventDefault();
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); return approve(); }
    const row = e.target.closest?.('.cr');
    if (!row || e.ctrlKey || e.metaKey || e.altKey) return;
    const all = order(), i = all.indexOf(row.dataset.id), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (all[to]) pick(all[to], 'row');
  }, true);

  Object.assign(ACT, {
    approve: b => { const d = +(b?.dataset.day || U.day); off = ''; UPLOAD.opening(d); go('certs-' + d); },
    certagain: () => { failure = ''; if (!list) shown = ''; load(); paint(); },
    /* Enter on the open one goes on to its fields. A press of the mouse stays in the list, for the arrows */
    certpick: (b, e) => { b.dataset.id === cur && !e?.detail ? focusPanel() : pick(b.dataset.id, 'row'); },
    certlist: () => { turnTo(false); $('cr-' + cur)?.focus({ preventScroll: true }); $('cr-' + cur)?.scrollIntoView({ block: 'nearest' }); },
    certskip: () => pick(after(cur), true),
    /* the second press of a double click would approve the next one before it was looked at */
    certok: (b, e) => { if (!(e?.detail > 1)) approve(); }, certall: approveAll,
    certkind: b => { draftOf(now()).kind = b.dataset.v; paint(); $('c-kind')?.focus({ preventScroll: true }); },
    certroom: b => { draftOf(now()).co = b.dataset.v; paint(); },
    certphone: b => put('phone', b.dataset.v),
    certnone: () => { put('phone', 'אין'); $('c-phone').focus(); },
    certpage: b => page(b.dataset.v), certjoin: () => page('choose'),
    certread: () => onThis('certRead', { id: cur }, '', false),
    certdel: () => onThis('certDelete', { id: cur }, 'הקובץ נמחק.'),
    certdate: () => askDate(now()),
    certmove: () => { if (!busy) moveTo([cur], []); },
    certsplit: async () => {
      const c = now(), key = await new Promise(ok => ask('איזה עמוד להפריד?', '', [...c.pages.filter(p => p.split).map(p => [p.label, '', () => ok(p.id)]), ['ביטול', '', () => ok(null)]]));
      if (key && cur === c.id) onThis('certSplit', { id: key }, 'העמוד הופרד, והוא מחכה ברשימה כתעודה נפרדת.', false);
    },
  });

  P.certs = {
    html() {
      const to = certsDay();
      if (to !== day || lastRoute !== 'certs') { if (to !== day) { list = null; cur = ''; } day = to; loading = 0; opened = false; again = false; told = new Set(); added = new Set(); failure = ''; }
      U.day = day; shown = ''; drawn = ''; onScreen = ''; listed = new Map(); panelAt = ''; view = null;
      return '';
    },
    mount() { draw(); drawn = cur; load(); },
    repaint() { if (LOCK.on() || shown === 'lock') paint(); load(); },
  };
  /* id: a certificate that was approved before, which only its day can open */
  const open = (to, id) => { off = want = id; go('certs-' + to); };
  return { open, typed: () => here() && typed().length > 0, away: () => away.size > 0, leaving, forget() { drafts = new Map(); away = new Map(); spots = new Map(); told = new Set(); added = new Set(); list = null; day = 0; cur = off = want = ''; PAPERS.forget(); } };
})();
