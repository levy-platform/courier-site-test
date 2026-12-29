'use strict';
/* «אפס מסלול» and «אפס יום» (rule 40). Both are behind the quiet ⋮ at the top of a day, away from the buttons of every day, and
   both are asked first in a window of their own. The engine decides what is asked, and gives `seen` with the question: the answer
   goes back with it, so that only what the mover saw is done. A closed day that is deleted is gone, and no «בטל» is offered.
     RESET.button(day)   the ⋮ of a day, or nothing when it has nothing to reset */

IC.more = '<circle cx="12" cy="5.5" r=".9"/><circle cx="12" cy="12" r=".9"/><circle cx="12" cy="18.5" r=".9"/>';

const RESET = (() => {
  /* The numbers are read before they are agreed to: a second click of the hand that opened the window is not an answer. */
  const READ_MS = 700, FAILED = 'הפעולה לא הצליחה. אפשר לנסות שוב בעוד רגע.';
  const kindOf = day => { const p = S.days[day]; return p?.state === 'closed' ? 'deleteDay' : p?.reset ? 'resetRoute' : ''; };
  const button = day => kindOf(day) ? `<button type="button" class="ib rs-m" data-act="daymenu" data-day="${day}" aria-label="עוד פעולות ליום הזה" aria-haspopup="true">${ic('more')}</button>` : '';

  /* win: {box, name, day, seen, busy, at}. One at a time, like every window. */
  let win = null;
  const up = w => win === w && w.box.isConnected;
  const shut = w => { if (!up(w)) return; win = null; closeModal(); };

  function draw(w, title, body, acts, focus = '[data-rs=x]') {
    w.box.setAttribute('aria-label', title);
    w.box.innerHTML = `<h2>${esc(title)}</h2>${body}<div class="acts">${acts}</div>`;
    w.at = performance.now();
    (w.box.querySelector(focus) ?? w.box).focus({ preventScroll: true });
  }
  const P = text => text ? String(text).split('\n').map(t => `<p>${esc(t)}</p>`).join('') : '';
  const no = (label = 'ביטול') => `<button type="button" class="btn" data-rs="x">${label}</button>`;
  const wait = (w, text) => draw(w, text, '', w.busy ? '' : no());
  /* what was not done stays on the screen until it is read */
  const tell = (w, title, text) => draw(w, title, `<div role="alert">${P(text)}</div>`, no('סגור'));

  function question(w, q) {
    w.seen = q.seen;
    const list = q.lines?.length ? `<ul>${q.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '';
    const lead = q.lead && (list || q.changed) ? `<p${q.changed ? ' class="rs-c" role="alert"' : ''}>${esc(q.lead)}</p>` : '';
    const opt = o => `<button type="button" class="btn${o.danger ? ' dng' : ''}" data-rs="${esc(o.key)}">${esc(o.label)}</button>`;
    draw(w, q.title, lead + list + P(q.text) + (q.warn ? `<p class="rs-w">${esc(q.warn)}</p>` : ''), q.options.map(opt).join('') + no());
  }

  function open(name, day) {
    const m = $('modal'), box = document.createElement('div');
    opener ??= openedFrom();
    box.className = 'dlg rs'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.tabIndex = -1;
    const w = win = { box, name, day, seen: '', busy: false, at: 0 };
    drawUnder(() => { m.replaceChildren(box); m.hidden = false; });
    m.onclick = e => {
      if (w.busy) return;   /* it is on its way, and what became of it has to be seen */
      const key = e.target === m ? 'x' : e.target.closest('[data-rs]')?.dataset.rs;
      if (key === 'x') shut(w);
      else if (key && performance.now() - w.at >= READ_MS) send(w, key);
    };
    send(w);
  }

  async function send(w, answer) {
    const by = person;
    w.busy = !!answer;
    wait(w, !answer ? 'בודק מה יש ביום…' : w.name === 'deleteDay' ? 'מוחק את היום…' : 'מאפס את המסלול…');
    let r;
    try { r = await ENGINE.run(w.name, { day: w.day, ...answer && { answer, seen: w.seen } }); } catch (e) { console.error(e); r = { ok: false, message: answer ? 'לא ברור מה קרה. רענן את הדף ובדוק את היום.' : FAILED }; }
    w.busy = false;
    if (person !== by) return;
    if (phase === 'in') { if (answer) SIGNIN.unsaved(r.ok); return; }
    if (r.ok) return done(w, r);
    if (!up(w)) return;   /* it was closed while the day was read */
    /* The password opens the sums and nothing more: the question is asked again from the start. */
    if (r.locked || r.ask && w.name === 'deleteDay' && LOCK.on()) { shut(w); LOCK.ask(answer ? undefined : () => open(w.name, w.day)); return; }
    if (r.ask) return question(w, r.ask);
    tell(w, !answer ? 'אי אפשר עכשיו' : r.unknown ? 'לא ברור אם היום נמחק' : w.name === 'deleteDay' ? 'היום לא נמחק' : 'המסלול לא אופס', r.message || FAILED);
  }

  function done(w, r) {
    if (w.name === 'deleteDay') { delete U.props[w.day]; if (route() === 'day' && U.day === w.day) U.stop = null; repaint(); }
    shut(w);
    if (r.message) say(r.message, r.files ? filesB(r.files) : undefined);
  }
  /* the day is gone, and its files wait for a connection */
  const filesB = label => ({ label, stay: true, run: async () => {
    const by = person;
    let r;
    try { r = await ENGINE.run('removeDayFiles', {}); } catch (e) { console.error(e); r = { ok: false, message: FAILED, files: label }; }
    if (person === by && phase !== 'in' && r.message) say(r.message, r.files ? filesB(r.files) : undefined);
  } });

  ACT.daymenu = b => {
    const day = +b.dataset.day, name = kindOf(day);
    if (!name) return;
    menu(`<button type="button" class="mi" data-act="resetday" data-day="${day}">${name === 'deleteDay' ? 'אפס יום' : 'אפס מסלול'}</button>`, b);
    $('pop').querySelector('button').focus();
  };
  ACT.resetday = b => {
    const day = +b.dataset.day, name = kindOf(day);
    closeMenu();
    if (!name) return;
    /* its numbers are sums */
    if (name === 'deleteDay' && LOCK.on()) LOCK.ask(() => open(name, day)); else open(name, day);
  };
  return { button };
})();
