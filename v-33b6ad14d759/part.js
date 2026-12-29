'use strict';
/* ---------- what customers paid: correcting a part payment, and how the money came ---------- */
/* «תיקון» of a part payment, as in the app: all that was received so far is written again, also less than it was.
   What is left, and what cannot be saved, are the engine's words (ENGINE.received). */
const fixB = (stop, day, text = 'תיקון', style = '') => `<button type="button" class="lnk"${style && ` style="${style}"`} data-act="fixgot" data-stop="${esc(stop)}" data-day="${day}">${text}</button>`;
/* in the window of a delivery. The engine says when there is something to correct */
const fixLink = x => x.fix ? fixB(x.id, x.day, 'תיקון מה שהתקבל') : '';
ACT.fixgot = b => fixGot(b.dataset.stop, +b.dataset.day, b);
async function fixGot(stop, day, b) {
  if (LOCK.on()) return LOCK.ask(() => fixGot(stop, day));
  /* a debt can be older than the months that were loaded */
  if (monOf(day) < S.from) {
    if (b) b.disabled = true;
    const r = await ENGINE.ensure(monOf(day), monOf(TODAY));
    if (b) b.disabled = false;
    if (!r.ok) { if (r.message) say(r.message); return; }
    /* another window was opened, or the sums were locked, while the month came */
    if (LOCK.on() || (b && !b.isConnected && !$('modal').hidden)) return;
  }
  const seen = ENGINE.received(stop, '');
  if (!seen) return say('הסכום השתנה בינתיים. בדוק ונסה שוב.');
  const now = text => { const r = ENGINE.received(stop, text); return r && r.total === seen.total && r.got === seen.got ? r : null; };
  const changed = f => { if (isUp(f)) { closeModal(); if (ENGINE.received(stop, '')) fixGot(stop, day); } };
  form('תשלום חלקי', `<div class="hint">${esc(seen.who)} · ${nis(seen.total)} בסך הכול</div>
    <div>התקבלו עד עכשיו ${nis(seen.got)}</div>
    <label>כמה התקבל עד עכשיו, בסך הכול?<input class="inp" inputmode="decimal" autocomplete="off" dir="ltr" style="text-align:right" value="${esc(seen.raw)}"><span class="hint" role="status">&nbsp;</span></label>`, 'שמור', f => {
    const typed = inp.value, r = now(typed);
    /* written here or on the phone while this window was open: the sums on it are not true any more */
    if (!r) { say('הסכום השתנה בינתיים. בדוק ונסה שוב.'); changed(f); return false; }
    if (!r.ok) return false;
    return act('setGot', { stop, typed, was: { total: seen.total, got: seen.got } }).then(done => {
      if (!done.ok && !LOCK.on() && !now('')) changed(f);
      return done;
    });
  });
  const f = $('modal').firstElementChild, inp = f.querySelector('input'), hint = f.querySelector('[role=status]'), ok = f.querySelector('.pri');
  inp.oninput = () => {
    const r = ENGINE.received(stop, inp.value);
    ok.disabled = !r?.ok;
    hint.style.color = r?.error ? 'var(--dngT)' : '';
    hint.textContent = r?.error || r?.hint || '\u00a0';
  };
  inp.oninput();
  inp.select();
}

/* How what was received in a day or a month was paid (S.ways). The parts come to «התקבלו», so what was typed in the tables for no delivery is one of them. */
const HAND = 'תיקון ידני בטבלה';
const waysOf = when => S.ways?.[when] ?? { list: [], hand: 0 };
function waysLine(day) {
  const { list, hand } = waysOf(day);
  return `${list.length ? `<div class="sub">${list.map(w => `${esc(w.name)} ${nis(w.amt)}`).join(' · ')}</div>` : ''}${hand ? `<div class="sub">כולל ${HAND}: ${nis(hand)}</div>` : ''}`;
}
const waysRows = m => { const { list, hand } = waysOf(m); return [...list.map(w => [w.name, w.amt, nis(w.amt)]), ...(hand ? [[HAND, hand, nis(hand)]] : [])]; };
