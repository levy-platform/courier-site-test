'use strict';
/* ---------- certificates that were approved and are not on the route of their day ----------
   The app lists them in its diary, under «לא במסלול». Which they are is the engine's (ENGINE.offRoute), after it asked
   the server about the day and about them, so a day that did not arrive yet has none here. A press on one opens what the
   app offers for it. The approval itself is on the screen of the certificates (certs.js). */
const OFFROUTE = (() => {
  const OLD = 6e4;                 /* ms. Another device may delete one, and nothing in the snapshot tells of it */
  let have = new Map(), going = 0; /* have: {r: the last answer, of: the S it was asked for, at} of each day */

  async function load(day) {
    if (going) return;             /* the paint after this one asks again if it has to */
    going = day;
    const by = person, asked = { of: S, at: Date.now() };
    let r;
    try { r = await ENGINE.offRoute(day); } catch (e) { console.error(e); r = { ok: false }; }
    going = 0;
    if (person !== by || phase !== 'ok') return;
    const was = have.get(day)?.r;
    /* what was known stays when a later question got no answer */
    if (!r.locked) have.set(day, { ...asked, r: !r.ok && was?.ok ? was : r });
    if (route() === 'day' && (U.day !== day || S !== asked.of || JSON.stringify(was) !== JSON.stringify(r))) soon();
  }
  /* nothing is asked while a change is being saved: another S comes after it */
  const due = day => { const h = have.get(day); return !S.busy && !S.offline && (!h || h.of !== S || Date.now() - h.at > OLD); };
  /* a stop that came since the answer has its certificate */
  const items = day => { const here = new Set(dayStops(day).map(x => x.certId)); return (have.get(day)?.r.items ?? []).filter(c => !here.has(c.id)); };

  function html(day) {
    /* nothing is asked while the sums are locked, so it is not known if there are any */
    if (LOCK.on()) return S.days[day] ? '<p class="note">כדי לראות תעודות שאושרו ואינן במסלול, <button type="button" class="lnk" data-act="money">פתח את הסכומים</button>.</p>' : '';
    if (due(day)) setTimeout(load, 0, day);
    if (have.get(day)?.r.ok === false && !S.offline) return `<div class="wait">${ic('info', 16)}<span>לא ידוע אם יש תעודות שאושרו ואינן במסלול.</span><button type="button" class="lnk" data-act="offagain">נסה שוב</button></div>`;
    const list = items(day);
    return list.length ? `<h3 class="cg">לא במסלול (${list.length})</h3>` + list.map(c => `<div class="srow cr" data-act="offcert" data-id="${esc(c.id)}" tabindex="0" role="button"><div class="sm"><b>${esc(c.title)}</b><small class="why">${esc(c.detail)}</small></div></div>`).join('') : '';
  }

  /* Its answer is not in the snapshot, so the day is asked about again after every command */
  async function send(day, name, args, done) {
    const r = await askThen(name, args, done);
    if (r.ok) { PAPERS.forget(); have.delete(day); }
    soon();
    return r;
  }
  function moveTo(day, c) {
    const f = FORMS.win('לאיזה יום להעביר את התעודה?', FORMS.DAYS, 'העבר', async () => {
      const to = await days.chosen();
      if (!to) return false;
      have.delete(to);
      return (await send(day, 'certMove', { ids: [c.id], to }, `תעודה אחת עברה מ-${dshort(day)} ליום ${dshort(to)}.`)).ok;
    });
    const days = FORMS.dayPicker(f, day, addDays(Math.min(day, TODAY), -60));
    days.start();
  }
  function open(id) {
    const day = U.day, r = have.get(day)?.r, c = items(day).find(x => x.id === id);
    if (!c) return;
    const paper = ['התעודה המקורית', '', () => paperWindow(c.id, c.title)], move = ['העבר ליום אחר', '', () => moveTo(day, c)], end = ['ביטול', ''];
    ask(c.title, [c.detail + '.', r.note].filter(Boolean).join(' '), r.closed ? [paper, move, end] : [
      ['בדוק ואשר', '', () => CERTS.open(day, c.id)], paper, move,
      /* it is read there, and there it waits for the approval after it */
      ['פענח מחדש', '', async () => { if ((await send(day, 'certRead', { id: c.id })).ok) CERTS.open(day, c.id); }],
      ['מחק', '', () => send(day, 'certDelete', { id: c.id }, 'הקובץ נמחק.')], end]);
  }
  Object.assign(ACT, {
    offcert: b => { if (LOCK.on()) return LOCK.ask(() => open(b.dataset.id)); open(b.dataset.id); },
    offagain: () => { have.delete(U.day); soon(); },
  });
  return { html, forget() { have = new Map(); } };
})();
