'use strict';
/* ---------- addresses like the one that is typed, under every field that takes one ----------
   A field asks for it with SUGGEST.attrs(kind): full, one field for the whole address; street and city, a pair in one
   form that is searched together and filled together. The address cells of the tables are known by themselves.
   What to offer is the app's own answer (ENGINE.suggest). The list of streets is a file of the site, read when the first
   such field is opened: nothing that is typed leaves the page, and without the file typing goes on as before. */
const SUGGEST = (() => {
  const WAIT = 150;
  const box = document.createElement('div');
  box.id = 'sg'; box.hidden = true; box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', 'כתובות דומות');
  $('app').append(box);

  const attrs = kind => ` data-sg="${kind}" role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off"`;
  /* the open cell is known only when the timer is over: the line above the table opens it after it got the focus */
  const kindOf = el => el?.dataset?.sg || (['xed', 'xfx'].includes(el?.id) && XL.edit.cell().startsWith('address|') ? 'cell' : '');
  const pair = el => ['street', 'city'].map(k => el.form.querySelector(`[data-sg=${k}]`));
  const textOf = el => ['street', 'city'].includes(el.dataset.sg) ? pair(el).map(e => e.value.trim()).filter(Boolean).join(', ') : el.value.trim();

  /* The list of streets. One that did not come is asked for again in the next field, and not at every letter. */
  let ready = null, tried = null;
  function load(el) {
    if (!ready && tried !== el) { tried = el; ready = ENGINE.streets('v-33b6ad14d759/streets.txt').then(r => r.ok, () => false).then(ok => { if (!ok) ready = null; return ok; }); }
    return ready;
  }

  let field = null, items = [], on = -1, timer = 0, left = '', chosen = null, own = false, held = false;

  function offers(el) {
    const kind = kindOf(el), text = textOf(el), city = kind === 'city' ? el.value.trim() : '';
    if (!kind) return [];
    const found = (kind === 'city' && !pair(el)[0].value.trim()) || text.length < 3 || !/\p{L}/u.test(text) ? [] : ENGINE.suggest(text);
    /* a street that is not on the list still has a city */
    if (!found.length && city && !FORMS.cities().includes(city)) return FORMS.cities().filter(c => c.startsWith(city)).slice(0, 4).map(c => ({ city: c }));
    return found;
  }
  /* An answer for a text that was changed meanwhile is never shown: only the last timer looks, at the text of now. */
  function look(el, wait) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const mine = timer, now = () => mine === timer && el.isConnected && document.activeElement === el;
      if (!now() || !kindOf(el)) return;
      if (!await load(el) || !now()) return;
      const text = textOf(el);
      text === chosen ? close() : show(el, offers(el), text);
    }, wait);
  }

  function show(el, list, text) {
    if (!list.length) return close();
    if (field !== el) close();
    field = el; items = list; on = -1; left = text;
    box.innerHTML = list.map((a, i) => `<div role="option" id="sg-${i}" aria-selected="false">${a.street && a.street !== a.city ? `<b>${esc(a.street)}</b><small>${esc(a.city)}</small>` : `<b>${esc(a.city)}</b>`}</div>`).join('');
    box.hidden = false;
    el.setAttribute('aria-controls', 'sg'); mark();
    follow();
  }
  function close() {
    if (!field) return;
    if (field.dataset.sg) field.setAttribute('aria-expanded', 'false');
    field.removeAttribute('aria-controls'); field.removeAttribute('aria-activedescendant');
    field = null; items = []; on = -1;
    box.hidden = true; box.innerHTML = '';
  }
  function mark() {
    if (field.dataset.sg) field.setAttribute('aria-expanded', 'true');
    [...box.children].forEach((e, i) => { e.classList.toggle('on', i === on); e.setAttribute('aria-selected', i === on); });
    if (on < 0) field.removeAttribute('aria-activedescendant'); else { field.setAttribute('aria-activedescendant', 'sg-' + on); box.children[on].scrollIntoView({ block: 'nearest' }); }
  }
  /* The list is above every window and cut by none, so it goes with its field by itself: a table that is scrolled, a window
     that grew, a screen that was drawn again. */
  let frame = 0;
  function follow() {
    cancelAnimationFrame(frame);
    if (!field) return;
    if (!field.isConnected || document.activeElement !== field || !place()) return close();
    frame = requestAnimationFrame(follow);
  }
  function place() {
    const r = field.getBoundingClientRect(), app = $('app').getBoundingClientRect(), k = app.width / $('app').offsetWidth;
    if (!r.width || !$('modal').hidden && !$('modal').contains(field)) return false;
    for (let e = field.parentElement; e && e !== $('app'); e = e.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(e).overflowY)) continue;
      const v = e.getBoundingClientRect();
      if (r.bottom < v.top + 4 || r.top > v.bottom - 4) return false;
    }
    const w = Math.max(r.width / k, 240), x = Math.max(8, Math.min((r.right - app.left) / k - w, $('app').offsetWidth - w - 8));
    box.style.width = w + 'px'; box.style.left = x + 'px';
    /* over a phone's keyboard there may be room for less than the whole list, and the rest of it is scrolled to */
    if (PHONE.matches) box.style.maxHeight = Math.max(96, Math.min(240, Math.max($('app').offsetHeight - (r.bottom - app.top) / k, (r.top - app.top) / k) - 14)) + 'px';
    const h = box.offsetHeight, under = (r.bottom - app.top) / k + 4, over = (r.top - app.top) / k - h - 4;
    box.style.top = (under + h + 8 > $('app').offsetHeight && over > 8 ? over : under) + 'px';
    return true;
  }

  /* The list waits a moment after a letter, and nobody chooses from the one of the text before: its house number is another. */
  function fresh() {
    const text = textOf(field);
    if (text === left) return false;
    clearTimeout(timer); timer = 0;
    show(field, offers(field), text);
    return true;
  }

  function pick(i) {
    const el = field, a = items[i], kind = kindOf(el);
    const put = (e, v) => {
      if (e.value === v) return;
      e.value = v; e.dispatchEvent(new Event('input', { bubbles: true }));
      if (kind !== 'cell') givenBack.add(e);   /* a script wrote it, so the page tells the change when the field is left (main.js) */
    };
    clearTimeout(timer); timer = 0;
    close();
    own = true;
    try {
      if (kind === 'city' && !a.street) put(el, a.city);
      else if (kind === 'street' || kind === 'city') {
        /* a place without streets is its own name */
        const [street, city] = pair(el), whole = a.street === a.city;
        put(city, a.city); put(street, whole ? '' : a.street);
      } else {
        put(el, a.full);
        /* the house number is still missing, and is typed after the street */
        if (a.street !== a.city && !/\d/.test(a.street)) el.setSelectionRange(a.street.length, a.street.length);
      }
    } finally { own = false; }
    chosen = textOf(el);
  }

  document.addEventListener('focusin', e => {
    if (e.target === field) return;
    /* the screen was drawn again, and this is the same field */
    if (field && !field.isConnected && kindOf(e.target) && textOf(e.target) === left) {
      const list = items, at = on;
      show(e.target, list, left); on = at; mark();
      return;
    }
    close(); chosen = tried = null;
    look(e.target, 0);
  }, true);
  document.addEventListener('input', e => {
    if (own || !(e.target.dataset?.sg || ['xed', 'xfx'].includes(e.target.id))) return;
    chosen = null;
    look(e.target, WAIT);
  }, true);
  /* Before every other listener. Only what the list does with a key stops here: with no address marked, Enter and Tab are of
     the form or the table, and only close the list. */
  addEventListener('keydown', e => {
    if (e.key !== 'Enter') held = false;
    if (held && e.repeat) { e.preventDefault(); e.stopPropagation(); return; }   /* the Enter that chose is still down */
    held = false;
    if (e.isComposing) return;
    if (e.key === 'Enter' || e.key === 'Tab') { clearTimeout(timer); timer = 0; }
    if (!field || e.target !== field) return;
    if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab'].includes(e.key)) fresh();
    if (!field) return;
    const mine = () => { e.preventDefault(); e.stopPropagation(); }, plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === 'Escape') { mine(); clearTimeout(timer); timer = 0; chosen = left; return close(); }
    if (!plain) return;
    const step = e.shiftKey ? 0 : { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { mine(); on = (on + step + items.length + 1) % (items.length + 1); if (on === items.length) on = -1; return mark(); }
    if (e.key === 'Enter' && !e.shiftKey) { if (on < 0) return close(); mine(); held = true; return pick(on); }
    if (e.key === 'Tab') { if (on >= 0 && !e.shiftKey) pick(on); else close(); }
  }, true);
  addEventListener('keyup', e => { if (e.key === 'Enter') held = false; }, true);
  /* the keyboard stays in the field */
  box.addEventListener('mousedown', e => e.preventDefault());
  box.addEventListener('click', e => { const o = e.target.closest('[role=option]'); if (o && field && !fresh()) pick([...box.children].indexOf(o)); });

  return { attrs };
})();
