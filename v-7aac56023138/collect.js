'use strict';
/* ---------- גבייה ---------- */
const told = (r, text) => say(text, r.undo ? { label: 'בטל', run: () => act('undo', { token: r.undo }) } : undefined);
const monShort = m => Math.floor(m / 100) === dayY(TODAY) ? mname(m) : mtitle(m);

/* Customers that were marked a moment ago: id → {row: as it was, undo, done: saved}. The row stays in its place for some seconds, so that a
   second click on the same spot does not mark the next customer. undo comes with the answer. */
const GOT = new Map(), GOT_WAIT = 6000;
let gotTimer = 0, gotOrder = [];
function debtRows() {
  for (const x of S.debts) for (const [id, g] of GOT) if (g.done && g.row.stop === x.stop) GOT.delete(id); // open again
  const list = [...S.debts];
  gotOrder.forEach((id, i) => {
    if (!GOT.has(id) || list.some(x => x.id === id)) return;
    const over = gotOrder.slice(0, i).reverse().find(o => list.some(x => x.id === o));
    list.splice(over ? list.findIndex(x => x.id === over) + 1 : 0, 0, GOT.get(id).row);
  });
  gotOrder = list.map(x => x.id);
  return list;
}
/* they all leave together, after the last one: a row that leaves moves the ones under it */
function gotLater() {
  clearTimeout(gotTimer);
  gotTimer = setTimeout(() => { GOT.clear(); if (route() === 'collect' && phase === 'ok') repaint(); }, GOT_WAIT);
}
addEventListener('hashchange', () => { if (route() !== 'collect') { GOT.clear(); gotOrder = []; } });
ACT.unpaid = async b => {
  const id = b.dataset.id, g = GOT.get(id);
  if (!g?.undo) return;
  b.disabled = true; unsay();
  if ((await act('undo', { token: g.undo })).ok) GOT.delete(id);
  b.disabled = false; repaint();
};
/* what stands where «התקבל» was takes no click */
const gotRow = (x, g) => `<tr>
        <td>${dshort(x.day)}<small>${x.day === TODAY ? 'היום' : ago(x.day)}</small></td><td><button type="button" class="lnk ink" data-act="debtday" data-day="${x.day}" data-stop="${esc(x.stop)}">${esc(debtName(x))}</button><small>${esc(x.addr)}</small></td>
        <td>${phoneH(x.phone)}</td><td class="num mu">${nis(x.amt)}</td>
        <td class="end"><span style="display:inline-flex;align-items:center;gap:14px">${g.undo ? `<button type="button" class="lnk" style="font-size:13px" data-act="unpaid" data-id="${esc(x.id)}">בטל סימון</button>` : ''}<button type="button" class="btn sm" disabled>${ic('check', 15)}התקבל</button></span></td></tr>`;
const debtRow = x => GOT.has(x.id) ? gotRow(x, GOT.get(x.id)) : `<tr>
        <td>${dshort(x.day)}<small>${x.day === TODAY ? 'היום' : ago(x.day)}</small></td><td><button type="button" class="lnk ink" data-act="debtday" data-day="${x.day}" data-stop="${esc(x.stop)}">${esc(debtName(x))}</button><small>${esc(x.addr)}</small></td>
        <td>${phoneH(x.phone)}</td><td class="num due">${x.got > 0 ? `נשארו ${nis(x.amt)}<small style="font-weight:400">התקבלו ${nis(x.got)} · ${fixB(x.stop, x.day, 'תיקון', 'font-size:inherit')}</small>` : nis(x.amt)}</td>
        <td class="end"><span style="display:inline-flex;align-items:center;gap:14px"><button type="button" class="lnk" style="font-size:13px" data-act="part" data-id="${esc(x.id)}">התקבל רק חלק</button><button type="button" class="btn sm" data-act="paid" data-id="${esc(x.id)}">${ic('check', 15)}התקבל</button></span></td></tr>`;
/* The tables count it too, and nobody is asked for it, so the two sums differ. The app does the same (rule 9). */
const coTyped = (co, m) => { const n = S.typed[m]?.[co]; return !n ? '' : `<small>${n > 0 ? `${m === monOf(TODAY) ? 'מתוכם' : 'עוד'} ${nis(n)} נכתבו בטבלאות בלי לקוח, ולא ייכנסו לגבייה` : `בטבלאות ירדו ${nis(-n)} בלי לקוח, והגבייה לא השתנתה`}</small>`; };
const unmarkB = c => `<button type="button" class="lnk" style="font-size:13px" data-act="counmark" data-id="${esc(c.id)}">בטל סימון</button>`;
/* What stands where «התקבל» was takes no click here too: a second press on that spot would take the mark back without a word. */
/* A month of a company, open (S.coDebts) or received (S.coGot). When only some of its deliveries were paid for it is open, and `got` is what was received. */
const coRow = c => S.coGot.includes(c)
  ? `<div><div><b>${CO[c.co]}</b><small>התקבל</small></div><span class="amt mu">${nis(c.amt)}</span><span class="colk">${unmarkB(c)}</span><button type="button" class="btn sm" disabled>${ic('check', 15)}התקבל</button></div>`
  : `<div><div><b>${CO[c.co]}</b><small>${c.got > 0 ? `התקבלו ${nis(c.got)} · השאר עוד לא התקבל` : 'עוד לא התקבל'}</small>${coTyped(c.co, c.month)}</div><span class="amt">${nis(c.amt)}</span><span class="colk">${c.got > 0 ? unmarkB(c) : ''}${c.items?.length > 1 ? `<button type="button" class="lnk" style="font-size:13px" data-act="copart" data-id="${esc(c.id)}">התקבל רק חלק</button>` : ''}</span><button type="button" class="btn sm" data-act="cogot" data-id="${esc(c.id)}">${ic('check', 15)}התקבל</button></div>`;

P.collect = {
  html() {
    const un = debtRows(), t = U.col.tab, now = monOf(TODAY);
    const cust = un.length ? `<div class="frame"><table class="t"><thead><tr><th>תאריך</th><th>לקוח</th><th>טלפון</th><th class="num">סכום</th><th></th></tr></thead><tbody>${un.map(debtRow).join('')}</tbody>
        ${S.owed ? `<tfoot><tr><td colspan="3">סה״כ פתוח אצל לקוחות</td><td class="num">${nis(S.owed.cust)}</td><td></td></tr></tfoot>` : ''}</table></div>
        <p class="note">«התקבל» מעדכן גם את «לקוחות» ואת «תזרים». לשיחה עם הלקוח פותחים את העצירה שלו.</p>`
      : '<div class="frame"><div class="empty">כל הלקוחות שילמו.</div></div>';
    const due = new Set(S.coDebts.map(c => c.month)); // a month that is still open stands before one that was received
    const rows = [...S.coDebts, ...S.coGot].sort((a, b) => due.has(b.month) - due.has(a.month) || a.month - b.month || KEYS.indexOf(a.co) - KEYS.indexOf(b.co));
    const ended = [...new Set(rows.map(c => c.month))].map((m, i) => `<div class="frame"${i ? ' style="margin-top:16px"' : ''}><div class="fhead">${mtitle(m)}<small>החודש נגמר</small></div><div class="rows">${rows.filter(c => c.month === m).map(coRow).join('')}</div></div>`).join('')
      || '<div class="frame"><div class="empty">אין חוב פתוח של החברות.</div></div>';
    const two = S.coDebts.some(c => c.got > 0 && c.items?.length > 1); // two links in one row
    const co = `<div${two ? ' class="two"' : ''}>${ended}</div>
      <div class="frame" style="margin-top:16px"><div class="fhead">${mtitle(now)}<small>החודש עוד רץ, הסכום עוד משתנה</small></div><div class="rows idle">${KEYS.map(k => {
        const n = parts(k, now).length;
        return `<div><div><b>${CO[k]}</b><small>${n ? delT(n) : 'אין אספקות'} עד עכשיו</small>${coTyped(k, now)}</div><span class="amt">${nis(total(k, now))}</span></div>`;
      }).join('')}</div></div>
      <p class="note">כל חברה היא שורה אחת לחודש, כמו באפליקציה. חודש נכנס לגבייה רק אחרי שהוא נגמר.</p>`;
    return `<div class="page"><div class="ph"><div><div class="meta">מה שעוד לא התקבל</div><h1>גבייה</h1></div></div>
      ${tabsH('ctab', t, [['cust', 'לקוחות', S.debts.length], ['co', 'חברות', S.coDebts.length]])}<div style="margin-top:16px">${t === 'co' ? co : cust}</div></div>`;
  },
};
ACT.ctab = b => { U.col.tab = b.dataset.v; render(); };
/* a debt can be older than the months that were loaded, and then its day is brought first */
ACT.debtday = async b => {
  const m = monOf(+b.dataset.day);
  if (m < S.from) { const r = await ENGINE.ensure(m, monOf(TODAY)); if (!r.ok) { if (r.message) say(r.message); return; } }
  ACT.day(b);
};

const debtOf = id => S.debts.find(x => x.id === id);
/* everything that is left. b is the pressed button: a second press while the first is on its way does nothing */
async function allPaid(x, b) {
  b.disabled = true;
  const g = { row: x, undo: null, done: false };
  GOT.set(x.id, g); clearTimeout(gotTimer);
  const r = await act('debtPaid', { id: x.id });
  b.disabled = false;
  if (GOT.get(x.id) === g) { if (r.ok) Object.assign(g, { undo: r.undo, done: true }); else GOT.delete(x.id); takeSnapshot(); gotLater(); repaint(); }
  if (r.ok) told(r, `${debtName(x)}: סומן שהתקבלו ${nis(x.amt)}`);
  return r;
}
ACT.paid = b => { const x = debtOf(b.dataset.id); if (x) allPaid(x, b); };

/* A typed sum, as the app reads it (parseNis): ₪ and commas between thousands are fine, two numbers are not. */
function parseSum(text) {
  const s = text.replace(/[\u200e\u200f]/g, '').replace(/₪|ש["״]ח/g, ' ').trim();
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d*)?$/.test(s)) return null;
  return Math.round(parseFloat(s.replace(/,/g, '')) * 100) / 100;
}
ACT.part = b => partOf(b.dataset.id);
function partOf(id) {
  if (LOCK.on()) return LOCK.ask(() => partOf(id));
  const x = debtOf(id);
  if (!x) return;
  form('תשלום חלקי', `<div class="hint">${esc(debtName(x))} · נשארו ${nis(x.amt)}</div>${x.got > 0 ? `<div>התקבלו עד עכשיו ${nis(x.got)} · ${fixB(x.stop, x.day)}</div>` : ''}
    <label>כמה התקבל עכשיו?<input class="inp" inputmode="decimal" autocomplete="off" dir="ltr" style="text-align:right"><span class="hint" role="status">&nbsp;</span></label>`, 'שמור', f => {
    const n = read(), now = debtOf(id);
    if (ok.disabled) return false;
    // written here or on the phone while this window was open: the sum on it is not true any more
    if (!now || now.amt !== x.amt) { say('הסכום השתנה בינתיים. בדוק ונסה שוב.'); if (now) partOf(id); return !now; }
    send(f, n);
    return false;
  });
  const f = $('modal').firstElementChild, inp = f.querySelector('input'), hint = f.querySelector('[role=status]'), ok = f.querySelector('.pri');
  const read = () => parseSum(inp.value);
  const look = () => {
    /* what will be left is the engine's. When the debt is not the one of this window any more nothing is said, and «שמור» says why */
    const n = read(), said = ENGINE.partPay(id, inp.value), same = said?.left === x.amt;
    ok.disabled = !(n > 0 && n <= x.amt) || same && !said.ok;
    hint.style.color = same && said.error ? 'var(--dngT)' : '';
    hint.textContent = same && (said.error || n > 0 && said.hint) || '\u00a0';
  };
  const send = async (f, n) => {
    const free = holdForm(f);
    let r;
    if (n === x.amt) r = await allPaid(x, ok);
    else {
      ok.disabled = true;
      r = await act('debtPaid', { id, amount: n });
      ok.disabled = false;
      const left = r.ok && debtOf(id);
      if (r.ok) told(r, `${debtName(x)}: התקבלו ${nis(n)}${left ? `, נשארו ${nis(left.amt)}` : ''}`);
    }
    free();
    /* also when the debt is gone, on the phone or here: the sum on the window is not true any more */
    if ((r.ok || !r.locked && !debtOf(id)) && isUp(f)) closeModal();
  };
  inp.oninput = look;
  look();
}

const coPart = (c, ids) => `נרשם תשלום על ${delT(ids.length)}, ${nis(ENGINE.companySum(c.id, ids))}`;
const coName = c => `${CO[c.co]}: ${monShort(c.month)}`;
/* ids: only these deliveries of the month */
async function coMark(c, ids = null) {
  const text = ids ? `${coName(c)}, ${coPart(c, ids)}` : `${coName(c)} סומן שהתקבל`;
  const r = await act('companyPaid', { id: c.id, ...(ids && { ids }) });
  if (r.ok) told(r, text);
  return r;
}
ACT.cogot = async b => {
  if (LOCK.on()) return LOCK.ask();
  const c = S.coDebts.find(c => c.id === b.dataset.id);
  if (!c) return;
  b.disabled = true;
  await coMark(c);
  b.disabled = false;
};
/* all that was received of the company for that month, also in another window or on the phone */
ACT.counmark = async b => {
  if (LOCK.on()) return LOCK.ask();
  unsay(); // its «בטל» may be about this same mark
  b.disabled = true;
  await act('companyUnpaid', { id: b.dataset.id });
  b.disabled = false;
};

/* A company that paid only for some of the deliveries: the ones it did not pay for are unmarked. */
ACT.copart = b => {
  if (LOCK.on()) return LOCK.ask(() => ACT.copart(b));
  const c = S.coDebts.find(c => c.id === b.dataset.id);
  if (!c) return;
  form('התקבל רק חלק', `<div class="hint">${CO[c.co]} · ${mtitle(c.month)}. הסר את הסימון מאספקות שעוד לא שולמו. אחרי השמירה אפשר לבטל עם «בטל סימון».</div>
    <div class="df-list" style="max-height:320px" role="group" aria-label="האספקות של החודש">${[...c.items].sort((a, b) => a.day - b.day).map(x => `<label class="df-row"><input type="checkbox" value="${esc(x.id)}" checked><span style="flex:1"><b>${esc(debtName(x))}</b><small>${dshort(x.day)} · ${esc(x.addr)}</small></span><span class="num">${nis(x.amt)}</span></label>`).join('')}</div>
    <div role="status" id="co-sum" style="font-weight:600"></div>
    <div class="hint" role="alert" hidden></div>`, 'שמור', f => {
    const ids = picked();
    if (!ids.length) return tell('צריך להשאיר לפחות אספקה אחת מסומנת.', true);
    // paid in part or changed on the phone while this window was open
    const now = S.coDebts.find(x => x.id === c.id);
    if (!now || now.amt !== c.amt || now.n !== c.n) { say('הסכום השתנה בינתיים. בדוק ונסה שוב.'); return true; }
    return coMark(now, ids.length === now.items.length ? null : ids);
  });
  const f = $('modal').firstElementChild, err = f.querySelector('[role=alert]');
  const picked = () => [...f.querySelectorAll('input:checked')].map(i => i.value);
  const tell = (text, bad) => { err.textContent = text; err.style.color = bad ? 'var(--dngT)' : ''; err.hidden = !text; return false; };
  const look = () => { const ids = picked(); $('co-sum').textContent = `${ids.length === c.items.length ? 'כל החודש מסומן' : `מסומנות ${ids.length} מתוך ${c.items.length}`} · ${nis(ENGINE.companySum(c.id, ids))}`; };
  f.addEventListener('change', () => { tell(''); look(); });
  /* everything is marked when the window opens, so an Enter that came too early would take the whole month as received */
  f.addEventListener('keydown', e => { if (e.key === 'Enter' && picked().length === c.items.length && e.target.matches('input')) { e.preventDefault(); tell('עוד לא הוסר אף סימון. אם כל החודש התקבל, לחץ «שמור».'); } });
  look();
};
