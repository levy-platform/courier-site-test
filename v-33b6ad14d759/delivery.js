'use strict';
/* ---------- recording a delivery and closing a day, as in the app's own form ----------
   What is shown, what is asked and what is refused is the engine's (deliveryForm, deliveryMeans, deliveryAfter, saveDelivery, closeDay). Here are
   the window, what was typed in it, and the buttons that open it:
     DELIVERY.can(x), DELIVERY.button(x, pri), DELIVERY.closeButton(day)   for the screen of a day
     ACT.deliver, ACT.closeday */

const DELIVERY = (() => {
  const UNCLEAR = 'הסכום לא ברור. כתוב מספר בשקלים, למשל 350.';
  const running = day => ['live', 'open'].includes(planOf(day).state);
  const can = x => !!x && running(x.day);
  const button = (x, pri) => can(x) ? `<button type="button" class="btn${pri ? ' pri' : ''}" data-act="deliver" data-id="${esc(x.id)}">${x.done ? 'ערוך מסירה' : 'רישום מסירה'}</button>` : '';
  const allDone = day => { const ds = dayStops(day); return running(day) && ds.length > 0 && ds.every(x => x.done); };
  const closeButton = day => allDone(day) ? `<button type="button" class="btn pri" data-act="closeday" data-day="${day}">סגור יום</button>` : '';

  /* null: nothing was typed. NaN: not one clear sum. «300 400» and «300, 400» are two (FORMS.feeOf) */
  const sumOf = text => {
    const t = text.replace(/[\u200e\u200f]/g, '').trim();
    return !t ? null : !/\d/.test(t) ? NaN : FORMS.feeOf(t) ?? NaN;
  };

  /* a row of buttons, one of them pressed */
  const pick = (g, label, list, cur, cls = '') => `<div class="fl dl-g" data-g="${g}"><span id="dl-${g}">${label}</span><div class="dl-c ${cls}" role="group" aria-labelledby="dl-${g}">${list.map(o => `<button type="button" data-v="${esc(o.key)}" aria-pressed="${o.key === cur}">${esc(o.label)}</button>`).join('')}</div></div>`;

  function open(id) {
    const x = byId(id), d = x && ENGINE.deliveryForm(id);
    if (!d) return;
    if (d.locked) return LOCK.ask(() => open(id));
    if (!d.ok) return say(d.message);
    /* what was chosen. The sums and the note are in their fields */
    const now = { outcome: d.outcome, failure: d.failure, method: d.method, settle: d.settle };
    let otherTaken = !!d.otherTaken, rows = 0, means = {};
    const f = FORMS.win(d.title, `<p class="df-sub dl-w"><b>${esc(d.name || who(x))}</b>${d.addr ? ' · ' + esc(d.addr) : ''}</p>
      ${pick('outcome', 'סטטוס מסירה', d.outcomes, now.outcome)}
      ${pick('failure', 'סיבת כשל', d.failures, now.failure, 'dl-3')}
      ${pick('method', 'שיטת תשלום', d.methods, now.method)}
      <div class="fl dl-g" data-g="other"><label for="dl-sum">סכום «התקבל» (₪)<input class="inp" id="dl-sum" value="${d.other ?? 0}" inputmode="decimal" autocomplete="off" dir="ltr"></label><span class="hint">${esc(d.notes.other)}</span></div>
      <div class="fl dl-g" data-g="lines"><div class="dl-h" aria-hidden="true"><span>מי משלם</span><span>דמי הובלה (₪)</span></div><div class="dl-l" role="group" aria-label="שורות תשלום"></div>
        <button type="button" class="lnk dl-add">${ic('plus', 15)}הוסף שורת תשלום</button>${d.transfer && d.notes.warehouse ? `<span class="hint">${esc(d.notes.warehouse)}</span>` : ''}</div>
      ${pick('settle', 'סטטוס גבייה', d.settles, now.settle)}
      <p class="hint dl-later">${esc(d.notes.later)}</p>
      ${d.got ? `<p class="hint dl-got">התקבלו עד עכשיו ${nis(d.got)}.</p>` : ''}
      <label class="dl-ask"><input type="checkbox"${d.asked ? ' checked' : ''}><span>הלקוח ביקש חשבונית</span></label>
      <p class="hint dl-co">${esc(d.notes.company)}</p>
      <label for="dl-note">הערה חופשית (לא חובה)<textarea class="inp" id="dl-note" rows="2" dir="auto">${esc(d.note)}</textarea></label>
      <input type="hidden" class="dl-now">`, 'שמור', send);
    f.classList.add('dl');
    const q = s => f.querySelector(s), group = g => q(`[data-g="${g}"]`), list = q('.dl-l'), lines = () => [...list.children], amt = r => r.querySelector('input'), payer = r => r.querySelector('select');
    const otherSum = q('#dl-sum'), asked = q('.dl-ask input'), note = q('#dl-note'), kept = q('.dl-now');

    /* ---- a line of payment. offer: it opened with the sum of the certificate. taken: that sum was taken off ---- */
    function addRow({ payer: who, amt: n, offer = false, taken = false }) {
      const i = ++rows, at = String(n ?? '');
      list.insertAdjacentHTML('beforeend', `<div class="dl-r"><select class="inp" id="dl-p${i}" aria-label="מי משלם">${who ? '' : '<option value="" selected>בחר חברה</option>'}${d.payers.map(p => `<option value="${esc(p.key)}"${p.key === who ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
        <input class="inp" id="dl-a${i}" value="${at}" inputmode="decimal" autocomplete="off" dir="ltr" aria-label="דמי הובלה בשקלים"><button type="button" class="ib" aria-label="הסר שורה" title="הסר שורה">${ic('x', 16)}</button></div>`);
      const r = list.lastElementChild;
      Object.assign(r, { offer, taken });
      return r;
    }
    for (const l of d.lines) addRow(l);

    /* ---- what is wrong is said at its place, until something changes there ---- */
    const quiet = g => { g?.querySelector('.df-bad')?.remove(); g?.querySelectorAll('[aria-invalid]').forEach(e => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); }); };
    function wrong(g, text, el) {
      quiet(g);
      g.insertAdjacentHTML('beforeend', `<span class="hint df-bad" id="dl-bad" role="alert">${esc(text)}</span>`);
      el.setAttribute('aria-invalid', true); el.setAttribute('aria-describedby', 'dl-bad');
      el.focus(); g.scrollIntoView({ block: 'nearest' });
      return false;
    }
    const choice = g => group(g).querySelector('[aria-pressed=true]') ?? group(g).querySelector('button');
    function wrongAt(r) {
      const row = r.field === 'line' && (lines()[r.line] ?? lines()[0]);
      if (row) return wrong(row, r.message, !payer(row).value && sumOf(amt(row).value) > 0 ? payer(row) : amt(row));
      if (r.field === 'other') return wrong(group('other'), r.message, otherSum);
      return group(r.field) ? wrong(group(r.field), r.message, choice(r.field)) : say(r.message);
    }

    /* ---- what the form says now ---- */
    const read = () => ({ outcome: now.outcome, method: now.method, other: sumOf(otherSum.value), otherTaken, lines: lines().map(r => ({ payer: payer(r).value || null, amt: sumOf(amt(r).value), offer: r.offer, taken: r.taken })) });
    const clear = a => ({ ...a, other: Number.isNaN(a.other) ? null : a.other, lines: a.lines.map(l => ({ ...l, amt: Number.isNaN(l.amt) ? null : l.amt })) });
    const meansOf = a => ENGINE.deliveryMeans({ token: d.token, ...clear(a) }) ?? {};
    function paint() {
      const other = now.method === 'other';
      means = meansOf(read());
      if (means.companyOnly) now.settle = null;   /* a customer that is chosen again is asked again (rule 43) */
      for (const g of ['outcome', 'failure', 'method', 'settle']) for (const b of group(g).querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', b.dataset.v === now[g]);
      group('failure').hidden = now.outcome !== 'failed';
      group('other').hidden = !other; group('lines').hidden = other;
      group('settle').hidden = q('.dl-ask').hidden = other || !!means.companyOnly;
      q('.dl-co').hidden = other || !means.companyOnly;
      q('.dl-later').hidden = group('settle').hidden || now.settle !== 'later';
      if (q('.dl-got')) q('.dl-got').hidden = group('settle').hidden;
      lines().forEach(r => { r.querySelector('.ib').hidden = lines().length < 2; });
      /* what was chosen counts as typed, for the question about leaving and for the lock (ui.js) */
      kept.value = JSON.stringify([now, asked.checked, lines().map(r => payer(r).value)]);
      kept.dataset.was ??= kept.value;
    }
    /* Another outcome or method moves the sum of the certificate, and the engine says where. What is not one clear sum stays as it was typed. */
    function follow(to) {
      const a = read(), n = ENGINE.deliveryAfter({ token: d.token, ...clear(a), ...to });
      n.lines?.forEach((l, i) => { const r = lines()[i]; r.taken = l.taken; if (!Number.isNaN(a.lines[i].amt) && l.amt !== a.lines[i].amt) amt(r).value = l.amt ?? ''; });
      otherTaken = !!n.otherTaken;
      if (n.lines && !Number.isNaN(a.other) && n.other !== a.other) otherSum.value = n.other ?? '';
    }
    function choose(g, v) {
      if (g === 'method' && v === 'other' && now.method !== 'other') {
        const no = meansOf({ ...read(), method: 'other' }).otherRefused;
        if (no) return wrong(group('method'), no, group('method').querySelector('[data-v=other]'));
      }
      if (g === 'outcome') follow({ toOutcome: v }); else if (g === 'method') follow({ toMethod: v });
      now[g] = v;
      if (g === 'outcome') { if (v !== 'failed') now.failure = null; quiet(group('failure')); lines().forEach(quiet); quiet(group('settle')); quiet(group('other')); }
      if (g === 'method') quiet(group('settle'));
    }

    f.addEventListener('click', e => {
      const b = e.target.closest('button'), g = b?.closest('.dl-g');
      if (!g) return;
      if (b.dataset.v) { quiet(g); choose(g.dataset.g, b.dataset.v); }
      else if (b.classList.contains('dl-add')) amt(addRow({ payer: d.transfer ? null : 'private', amt: null })).focus();
      else { const r = b.closest('.dl-r'), to = r.nextElementSibling ?? r.previousElementSibling; r.remove(); amt(to).focus(); }
      paint();
    });
    /* the arrows go along a row of buttons, and choose nothing */
    f.addEventListener('keydown', e => {
      const step = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key], row = e.target.dataset?.v && e.target.closest('.dl-c');
      if (!step || !row) return;
      e.preventDefault();
      const all = [...row.children];
      all.at((all.indexOf(e.target) + step) % all.length).focus();
    });
    f.addEventListener('input', e => { quiet(e.target.closest('.dl-r,.dl-g')); if (e.target.closest('.dl-r')) quiet(group('method')); paint(); });

    async function send() {
      const a = read(), other = now.method === 'other', bad = lines().find((r, i) => Number.isNaN(a.lines[i].amt));
      if (other ? Number.isNaN(a.other) : bad) return other ? wrong(group('other'), UNCLEAR, otherSum) : wrong(bad, UNCLEAR, amt(bad));
      const first = !d.revising, shown = !group('settle').hidden;
      const r = await askThen('saveDelivery', { token: d.token, ...clear(a), failure: now.failure, settle: shown ? now.settle : null, asked: shown ? asked.checked : d.asked, note: note.value.trim() });
      if (!r.ok) {
        /* said at its place, once the window is free again */
        if (r.field) { unsay(); setTimeout(() => { if (f.isConnected) wrongAt(r); }); }
        return false;
      }
      saved(d, r.failed ?? now.outcome === 'failed', first, r.message);
      return true;
    }
    paint();
    choice('outcome').focus();
  }

  function saved(d, failed, first, message) {
    const last = first && allDone(d.day), text = message || (failed ? (d.name || KIND.transfer) + ' · לא נמסרה.' : 'המסירה נשמרה.');
    /* one that failed is mostly brought on another day. The day has its own button for closing it */
    if (failed) say(text, { label: 'העתק ליום אחר', opens: true, run: () => ACT.copyday({ dataset: { id: d.id } }) });
    else if (last) say(text + ' זו הייתה העצירה האחרונה, ואפשר לסגור את היום.', { label: 'סגור יום', opens: true, run: () => close(d.day) });
    else say(text);
  }

  /* A customer without a name who owes: whose debt is it? He can also go on without one, as in the app. */
  function askName({ title, text }, go) {
    const f = FORMS.win(title, `<p class="dl-w dl-ask-n">${esc(text)}</p><label for="dl-name">שם הלקוח<input class="inp" id="dl-name" autocomplete="off" dir="auto"></label>
      <button type="button" class="lnk dl-no">המשך בלי שם</button>`, 'שמור והמשך', async () => {
      const name = $('dl-name').value.trim();
      setTimeout(() => go(name));
      return true;
    });
    f.classList.add('dl');
    f.querySelector('.dl-no').onclick = () => { closeModal(); go(''); };
    const ok = f.querySelector('.acts .pri'), can = () => { ok.disabled = !$('dl-name').value.trim(); };
    $('dl-name').oninput = can; can();
    $('dl-name').focus();
  }

  /* ---- closing a day. Only by a press, and the engine asks first (rule 22) ---- */
  let closing = false;
  async function close(day, answer, names = {}) {
    if (closing) return;
    let r;
    closing = true; unsay();
    try { r = await act('closeDay', { day, names, ...(answer && { answer }) }, '', false); } finally { closing = false; }
    if (r.ok) return say(r.message || 'היום נסגר.', { label: 'פתח את הטבלאות', opens: true, run: () => XL.open('cash', { m: monOf(day), day }) });
    /* the password is asked for, and after it the question comes again, with the names that were typed: a day is never closed by itself */
    if (r.locked) return LOCK.ask(() => close(day, undefined, names));
    if (r.needName) return askName(r.needName, name => close(day, answer, { ...names, [r.needName.id]: name }));
    /* what is owed may have changed since the question, and then it asks again */
    if (r.ask) ask(r.ask.title, r.ask.text, [...r.ask.options.map(o => [o.label, o.note, () => close(day, o.key, names)]), ['ביטול', '', null]]);
  }

  /* opening the form or the question changes no money, so it goes on after the password */
  ACT.deliver = b => { const id = b?.dataset.id || U.stop; if (byId(id)) LOCK.ask(() => open(id)); };
  ACT.closeday = b => { const day = +b?.dataset.day || U.day; LOCK.ask(() => close(day)); };

  return { can, button, closeButton };
})();
