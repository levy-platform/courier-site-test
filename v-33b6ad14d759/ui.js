'use strict';
/* Small pieces every screen uses: icons, escaping, the toast, dialogs and menus. */

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
/* The name of a file runs from left to right, so that its ending stays at its end, and the Hebrew words in it stay in their place. */
const FILE = /\.(pdf|jpe?g|png|webp|heic)$/i, HEB = /[\u0590-\u05FF]+(?:[ _'"-]+[\u0590-\u05FF]+)*/g;
const fileT = name => { let at = 0, out = ''; for (const m of String(name).matchAll(HEB)) { out += esc(name.slice(at, m.index)) + `<bdi dir="rtl">${esc(m[0])}</bdi>`; at = m.index + m[0].length; } return `<bdi dir="ltr" class="fn">${out}${esc(name.slice(at))}</bdi>`; };
const nameT = text => FILE.test(text) ? fileT(text) : esc(text);
const ltr = s => `<span class="ltr">${esc(s)}</span>`;

const IC = {
  coffee: '<path d="M4 9h13v6.5a4.5 4.5 0 0 1-4.5 4.5h-4A4.5 4.5 0 0 1 4 15.5z"/><path d="M17 10.5h1.5a2.75 2.75 0 0 1 0 5.5H17M8 2.5v3M12.5 2.5v3"/>',
  home: '<rect x="3" y="3" width="7.5" height="9" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="5.5" rx="1.6"/><rect x="13.5" y="12" width="7.5" height="9" rx="1.6"/><rect x="3" y="15.5" width="7.5" height="5.5" rx="1.6"/>',
  cal: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  route: '<circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="5.5" r="2.5"/><path d="M8.5 18.5H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M3 14.75h18M9.5 9.5V20"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v4"/><rect x="4" y="9" width="17" height="11" rx="2.5"/><path d="M4 7.5V17.5"/><path d="M16.5 14.5h.01"/>',
  chart: '<path d="M5 20v-8M12 20V5M19 20v-11"/><path d="M3 20.5h18"/>',
  prefs: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  spark: '<path d="M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z"/><path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  chevL: '<path d="M14.5 6l-6 6 6 6"/>', chevR: '<path d="M9.5 6l6 6-6 6"/>', chevD: '<path d="M6 9.5l6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  grip: '<circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/>',
  wh: '<path d="M3 21V9l9-5 9 5v12"/><path d="M8 21v-8h8v8M8 17h8"/>',
  house: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  spot: '<path d="M12 21.5s-7-6.6-7-11.7a7 7 0 0 1 14 0c0 5.1-7 11.7-7 11.7z"/><circle cx="12" cy="9.8" r="2.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  cut: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5L20 18M8 16.5L20 6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  paste: '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 3h6v4H9z"/>',
  brush: '<path d="M4 4h12v5H4z"/><path d="M16 6.5h3.5v5H11v3"/><rect x="9.5" y="14.5" width="3" height="6" rx="1"/>',
  bucket: '<path d="M4.5 11.5L11 5l7 7-5.6 5.6a2 2 0 0 1-2.8 0l-4.1-4.1a1.4 1.4 0 0 1 0-2z"/><path d="M8.5 3L11 5.5"/><path d="M20 15s1.6 2.1 1.6 3.2a1.6 1.6 0 0 1-3.2 0C18.4 17.1 20 15 20 15z"/>',
  fontA: '<path d="M6.5 17L12 4l5.5 13M8.6 12.5h6.8"/>',
  alR: '<path d="M4 6h16M10 10.5h10M4 15h16M10 19.5h10"/>',
  alC: '<path d="M4 6h16M7 10.5h10M4 15h16M7 19.5h10"/>',
  alL: '<path d="M4 6h16M4 10.5h10M4 15h16M4 19.5h10"/>',
  down: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  kbd: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9"/>',
  xls: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9.5 12.5l5 5M14.5 12.5l-5 5"/>',
  truck: '<path d="M3 6.5h10.5v9H3z"/><path d="M13.5 10h4l3 3v2.5h-7"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>',
  send: '<path d="M4 12l16-7-6 15-3-6z"/><path d="M11 14l4-4"/>',
  fit: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>',
  swap: '<path d="M8 20V5M4.5 8.5L8 5l3.5 3.5"/><path d="M16 4v15M12.5 15.5L16 19l3.5-3.5"/>',
  minus: '<path d="M5 12h14"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  chat: '<path d="M20 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.3A8 8 0 1 1 20 11.5z"/>',
  out: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 8l4 4-4 4M19 12H9.5"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
};
const ic = (n, s = 18, cls = '') => `<svg class="ic${n === 'grip' ? ' f' : ''} ${cls}" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true">${IC[n]}</svg>`;

/* ---- toast, with one optional action such as "בטל". stay: until the action is pressed, or the screen changes ---- */
let toastT, toRead = '', saying = false, staying = false, spoken = 0; // spoken: how many words there were. toRead: what stays until it is pressed, on every screen. saying: another word is on the screen too
function say(text, act) {
  if (phase === 'in') return; // nobody sees it, and the next person must not
  clearTimeout(toastT); saying = true; spoken++;
  drawToast(`<span>${esc(LOCK.veil(text))}</span>` + (act ? `<button type="button" id="toast-act">${esc(act.label)}</button>` : ''));
  /* opens: it brings a window or another screen, and would take the place of the one that is open and of what was typed there */
  if (act) $('toast-act').onclick = () => { if (act.opens && !$('modal').hidden) return say('קודם שמור או סגור את החלון הפתוח.', act); unsay(); act.run(); };
  staying = !!act?.stay;
  if (!staying) toastT = setTimeout(unsay, act || String(text).length > 60 ? 5000 : 3200);
}
function drawToast(html) {
  const t = $('toast');
  t.innerHTML = html + (toRead ? `<span class="kept">${esc(toRead)}</span><button type="button" id="toast-ok">הבנתי</button>` : '');
  if (toRead) $('toast-ok').onclick = () => { toRead = ''; if (saying) for (const x of t.querySelectorAll('.kept,#toast-ok')) x.remove(); else unsay(); };
  t.classList.add('on');
}
/* The last word was read, or is not true any more. */
function unsay() {
  clearTimeout(toastT); saying = staying = false;
  if (toRead) drawToast(''); else $('toast').classList.remove('on');
}
/* The mover may be away from the page, or look at another screen: it stays until it is pressed. */
function mustSee(text) {
  if (!text || phase === 'in') return;
  if (!toRead.includes(text)) toRead = toRead ? toRead + ' ' + text : text;
  if (!saying) return drawToast('');
  for (const x of $('toast').querySelectorAll('.kept,#toast-ok')) x.remove();
  const now = [...$('toast').childNodes]; drawToast(''); $('toast').prepend(...now);
}
/* One more thing to read beside what is on the screen, and time to read both. */
function sayMore(text) {
  const s = saying && $('toast').querySelector('span');
  if (!s) return say(text);
  if (!s.textContent.includes(text)) s.textContent += ' ' + text;
  if (!staying) { clearTimeout(toastT); toastT = setTimeout(unsay, 5000); }
}
addEventListener('hashchange', () => { if (staying) unsay(); });

/* ---- a dialog that asks one question. An answer that deletes is red. options: [label, hint, fn, kind]. kind: of the certificate that the label names ---- */
let opener = null; // where the focus was before the dialog, and how to find it when the screen was drawn again
const openedFrom = () => { const el = document.activeElement; return { el, path: el && el !== document.body && !$('modal').contains(el) ? pathOf(el) : '' }; };
/* a window is open, also when it was asked meanwhile about leaving it, or when it waits under the password */
const isUp = f => f.isConnected || waiting === f || LOCK.keeps(f);
function ask(title, text, options) {
  const m = $('modal');
  const back = LOCK.aside();
  opener ??= openedFrom();
  waiting = m.querySelector('form.dlg') ?? waiting;
  title = LOCK.veil(title); text = LOCK.veil(text);
  const html = `<div class="dlg" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="opts">`
    + options.map(([l, s, , kind], i) => `<button type="button" data-o="${i}"${/(^|ו)מחק|^הסר|^צא בלי/.test(l) ? ' class="red"' : ''}>${inkCert(LOCK.veil(l), kind)}${s ? `<small>${esc(LOCK.veil(s))}</small>` : ''}</button>`).join('') + '</div></div>';
  drawUnder(() => { m.innerHTML = html; m.hidden = false; }); // it may open under the pointer, in the middle of a press
  m.onclick = e => {
    const b = e.target.closest('[data-o]');
    if (b) { closeModal(); options[b.dataset.o][2]?.(); back?.(); }
    else if (e.target === m) { closeModal(); options[options.length - 1][2]?.(); back?.(); }
  };
  m.querySelector('button').focus();
}
/* The keyboard starts on the last answer, the one that keeps what was typed: Esc and then Enter must not throw it away. */
const stayFirst = () => $('modal').querySelector('.opts button:last-child')?.focus();
/* ---- a dialog with a small form. body is html; onOk gets the dialog element and returns false to stay open.
     It may also return a promise, such as act()'s: the dialog waits for it, and stays open on false or {ok: false} ---- */
function form(title, body, okLabel, onOk) {
  const m = $('modal');
  opener ??= openedFrom();
  m.innerHTML = `<form class="dlg" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2><div class="form" style="margin-top:14px">${body}</div>
    <div class="acts"><button type="button" class="btn" data-x="1">ביטול</button><button class="btn pri">${esc(okLabel)}</button></div></form>`;
  m.hidden = false;
  const f = m.firstElementChild;
  f.onsubmit = async e => {
    e.preventDefault();
    const ok = f.querySelector('.acts .pri');
    if (ok.disabled) return;
    let r = onOk(f);
    if (r?.then) { ok.disabled = true; const free = holdForm(f); try { r = await r; } finally { ok.disabled = false; free(); if (f.isConnected && !f.contains(document.activeElement)) ok.focus(); } }
    if (r !== false && r?.ok !== false && isUp(f)) closeModal();
  };
  /* «ביטול» is meant. A click beside the window, or Esc, may be a slip, and asks first when something was typed */
  m.onclick = e => { if (e.target.closest('[data-x]')) closeModal(); else if (e.target === m) typedIn(f) ? leaveWindow() : closeModal(); };
  f.querySelector('input,select,textarea')?.focus();
}
/* While a window is being saved nothing in it changes: what was typed on would go with the window, and nobody would know.
   Gives the function that lets it go. «ביטול» works all the time. */
function holdForm(f) {
  const body = f.querySelector('.form'), at = document.activeElement, was = body.inert;
  body.inert = true;
  if (!was && f.contains(at)) { f.tabIndex = -1; f.style.outline = 'none'; f.focus({ preventScroll: true }); } // not on «ביטול», where a Space would press it
  return () => { body.inert = was; if (!was && document.activeElement === f && f.contains(at)) at.focus({ preventScroll: true }); };
}
let waiting = null; // the form that is under a question
const typedIn = f => !!f && ([...f.querySelectorAll('select')].some(e => !(e.selectedOptions[0]?.defaultSelected ?? true) && (e.selectedIndex > 0 || [...e.options].some(o => o.defaultSelected))) || [...f.querySelectorAll('input,textarea')].some(e => e.type !== 'checkbox' && e.type !== 'radio' && e.value.trim() !== (e.dataset.was ?? e.defaultValue).trim()));
const typedWindow = () => !$('modal').hidden && (typedIn($('modal').querySelector('form.dlg') ?? waiting) || LOCK.holds());
function leaveWindow(then) {
  const m = $('modal'), f = m.querySelector('form.dlg'), click = m.onclick, at = document.activeElement, from = opener;
  if (!f) return; // a question about it is open, and stays
  const sent = !!f.querySelector('.form')?.inert; // «שמור» was pressed, and going out does not stop it (holdForm)
  ask(sent ? 'השמירה כבר בדרך' : 'לצאת בלי לשמור?', sent ? 'סגירת החלון לא תבטל אותה.' : 'מה שכתבת בחלון הזה יימחק.', [[sent ? 'סגור את החלון' : 'צא בלי לשמור', '', then], [sent ? 'חזור לחלון' : 'המשך לערוך', '', () => {
    m.replaceChildren(f); m.onclick = click; m.hidden = false; opener = from;
    (f.contains(at) ? at : f.querySelector('input,textarea')).focus();
  }]]);
  stayFirst();
}
/* Closes what is open as Esc does, so that whoever waits for an answer hears that there is none. A window that waited under it comes back, and goes too. */
async function shutWindows() {
  for (let i = 0; i < 5 && !$('modal').hidden; i++) { $('modal').click(); for (let j = 0; j < 20; j++) await null; }
}
function closeModal() {
  waiting = null;
  $('modal').hidden = true; $('modal').innerHTML = ''; $('modal').onclick = null;
  if (opener?.el?.isConnected) opener.el.focus({ preventScroll: true });
  else if (opener?.path) ($('app').querySelector(opener.path) ?? $('view')).focus({ preventScroll: true });
  opener = null;
}

/* ---- a menu that opens next to an element or at a point ---- */
let menuFrom = null;
function menu(html, at) {
  const p = $('pop'), app = $('app').getBoundingClientRect(), k = app.width / $('app').offsetWidth;
  menuFrom = at.getBoundingClientRect ? at : null;
  p.innerHTML = html; p.hidden = false; p.style.width = ''; p.style.visibility = 'hidden'; p.style.left = '0px'; p.style.top = '0px';
  const w = p.offsetWidth, h = p.offsetHeight, W = $('app').offsetWidth, H = $('app').offsetHeight;
  let x, y;
  if (at.getBoundingClientRect) { const r = at.getBoundingClientRect(); x = (r.right - app.left) / k - w; y = (r.bottom - app.top) / k + 4; }
  else { x = (at.x - app.left) / k - w; y = (at.y - app.top) / k; }
  p.style.left = Math.max(8, Math.min(x, W - w - 8)) + 'px';
  p.style.top = Math.max(8, Math.min(y, H - h - 8)) + 'px';
  p.style.visibility = '';
}
function closeMenu() {
  const back = $('pop').contains(document.activeElement) && menuFrom;
  $('pop').hidden = true; $('pop').innerHTML = ''; menuFrom = null;
  if (back && back.isConnected) back.focus({ preventScroll: true }); // the keyboard goes on from where it was
}

/* ---- the small dark label that follows the pointer over a chart ---- */
function tip(html, e) {
  const t = $('tip');
  if (!html) { t.hidden = true; return; }
  const app = $('app').getBoundingClientRect(), k = app.width / $('app').offsetWidth;
  t.innerHTML = html; t.hidden = false;
  const x = (e.clientX - app.left) / k, y = (e.clientY - app.top) / k;
  t.style.left = Math.max(8, Math.min(x - t.offsetWidth / 2, $('app').offsetWidth - t.offsetWidth - 8)) + 'px';
  t.style.top = Math.max(8, y - t.offsetHeight - 12) + 'px';
}
