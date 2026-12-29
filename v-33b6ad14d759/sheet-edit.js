'use strict';
/* Typing in the sheet: keys, the open cell, the clipboard, fill, colors and the menu of the cells.
   sheet.js draws and selects. Everything here goes to the engine as a command, and the engine decides. */

XL.edit = (() => {
  const QUICK = XL.QUICK;
  /* the light blue of «ביקש חשבונית» is not offered next to the mark itself: a cell painted by it would only look marked */
  const ASKED = 'BDD7EE';
  const FILLS = ['#FFF2CC', '#FCE4D6', '#E2EFDA', '#DDEBF7', '#BDD7EE', '#D9D9D9', '#F8CBAD', '#FFE699', '#C6E0B4', '#FFFFFF',
    '#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#7030A0', '#808080'];
  const INKS = ['#000000', '#FF0000', '#C00000', '#4472C4', '#0070C0', '#70AD47', '#548235', '#7030A0', '#808080', '#FFFFFF'];
  const NOT_HERE = 'את התא הזה אי אפשר לשנות.', NOT_TYPED = 'את התא הזה לא ממלאים בהקלדה, ולכן שום תא לא השתנה.',
    OUTSIDE = 'התא שנבחר הוא מחוץ לטבלה, ולכן שום דבר לא הודבק. בחר תא בתוך הטבלה ונסה שוב.', NO_CUT = 'את התא הזה אי אפשר לרוקן, ולכן שום תא לא נגזר. אפשר להעתיק.',
    CUT_ELSEWHERE = 'מה שנגזר אפשר להדביק רק באותה טבלה ובאותו חודש, ולכן שום תא לא השתנה. כדי להדביק כאן, העתק במקום לגזור.', CUT_GONE = 'הגזירה בוטלה, ולכן שום תא לא השתנה. גזור או העתק שוב.',
    OLD_COPY = 'ההעתקה האחרונה לא נקלטה, ולכן שום דבר לא הודבק. העתק שוב.', NO_CLEAR = 'אין כאן תא שאפשר לרוקן.', NEVER_EMPTY = 'התא הזה לא יכול להישאר ריק.', NO_COLOR = 'את התא הזה אי אפשר לצבוע.', NO_LOOK = 'את העיצוב של התא הזה אי אפשר לשנות.',
    noCopy = () => PHONE.matches ? 'הדפדפן לא הרשה להעתיק.' : 'ההעתקה לא הצליחה. אפשר להעתיק במקשים Ctrl+C.', undoes = () => PHONE.matches ? 'אפשר להחזיר בחץ «בטל» שמעל הטבלה.' : 'אפשר להחזיר ב-Ctrl+Z.',
    METHOD_T = 'אפשר לכתוב כאן ביט, פייבוקס, העברה או אחר.';

  /* open: the cell that is typed in: {f, m, r, c, id, raw, how, done}. how: 'over' typed over the cell, 'in' inside its
     text, 'bar' in the line above the table. done: the write that is under way.
     refused: the engine said why the value of the open cell cannot be, and it was not changed since.
     lost: commands that the server did not take, so their cells show what they had: {name, args, vs: {id: text}, sure}. They wait here
     until they are sent again, until the cells have the values, or until the person gives them up.
     stray: a step back or forward that the server did not take: {name, args, unknown}.
     clip: what was copied or cut here. taken: its cells, also after the frame around it is gone. cutOut: a cut that was not pasted, {f, m, tsv}: pasted as a copy, a sum would be counted twice. busy: a command is on its way, and keys wait in line for it. */
  let open = null, clip = null, taken = null, cutOut = null, painter = null, last = null, busy = 0, line = [], late = 0, copied = 0, ownMenu = 0, lost = [], stray = null, owner = null, slow = false, deaf = null, turn = false,
    lastFill = '#FFFF00', lastInk = '#FF0000';

  const xs = () => $('xs'), focusGrid = () => { if ($('modal').hidden) xs()?.focus({ preventScroll: true }); };
  const where = () => ({ file: U.xl.f, month: U.xl.m });
  const still = w => route() === 'tables' && w.file === U.xl.f && w.month === U.xl.m;
  /* where it stands: r, c the active cell, r2, c2 the opposite corner */
  const pos = () => U.xl, go2 = (r, c, r2 = r, c2 = c) => XL.select(r, c, r2, c2, { scroll: false });
  const rng = () => { const g = XL.sel(); return { r1: g.r, r2: g.r2, c1: g.c, c2: g.c2 }; };
  const at = (r, c) => XL.cell(r, c);
  const cur = () => at(pos().r, pos().c);
  const txt = v => String(v ?? '');
  const rawOf = cell => txt(cell.raw ?? cell.t);
  /* what the mover chooses from four words, and not a free text */
  const isMethod = (cell, c, f = U.xl.f) => !!cell.stop && (cell.k === 'method' || (f === 'cust' && c === 5));
  const canType = (cell, c) => !!cell.id && (cell.edit || isMethod(cell, c) || cell.k === 'sent');
  const holds = cell => txt(cell.t) !== '';
  const clears = (cell, c) => holds(cell) && !!cell.edit && cell.canBeEmpty !== false && !isMethod(cell, c);
  const each = (g, fn) => { for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) fn(at(r, c), r, c); };
  const picked = () => { const a = []; each(rng(), (cell, r, c) => a.push({ cell, r, c })); return a; };
  const oneLine = s => txt(s).replace(/\s*[\r\n]+\s*/g, ' ').trim();
  const lastRow = () => XL.rows() - 1, lastCol = () => XL.cols() - 1;

  /* ---------- sending ---------- */
  const STEP = /^(sheetUndo|sheetRedo|undo)$/;
  /* act() shows a refusal and asks what the engine asks. No words with a refusal: the person closed the question. {ok, cancelled} */
  async function send(name, args) {
    busy++;
    const long = setTimeout(() => { slow = true; if (xs() && XL.sheet()) XL.paintStatus(); }, 400);
    try {
      const r = await act(name, args);
      if (r.ok && r.message) (r.read ? mustSee : say)(r.message);
      if (r.unsaved && STEP.test(name)) { stray = { name, args, unknown: !!r.unknown }; owner = S.account?.email ?? person; }
      else if (r.unsaved) lose(name, args, !r.unknown);
      else { if (r.ok || STEP.test(name)) stray = null; if (r.ok) found(name, args); } // after another change, it is not that step that would be taken back
      return r.ok || r.message ? r : { ok: false, cancelled: true, locked: !!r.locked };
    } finally { busy--; clearTimeout(long); slow = false; if (xs() && XL.sheet()) XL.paintSel(); if (away1) setTimeout(tellGone, 0); }
  }
  const idsOf = a => a.writes?.map(w => w.id) ?? a.ids ?? a.keys ?? (a.stop ? [a.stop] : []);
  const about = (name, a) => a.stop ? 'stop' : [a.file, a.month, name === 'markCells' ? 'look' : KIND[a.mark] ? 'kind' : a.mark ?? ''].join('|');
  /* A later command on the same cells says all that there is to say about them. A look or a payment has several parts, and a color says nothing about the bold. */
  function found(name, args) {
    const ids = new Set(idsOf(args)), what = about(name, args), parts = args.stop || name === 'markCells';
    lost = lost.filter(l => about(l.name, l.args) !== what || !idsOf(l.args).every(id => ids.has(id)) || parts && !Object.keys(l.args).every(k => k in args));
  }
  function lose(name, args, sure) {
    found(name, args); owner = S.account?.email ?? person; // the session may have ended with it
    lost.push({ name, args, sure, vs: Object.fromEntries((args.writes ?? []).map(w => [w.id, w.text])) });
  }
  /* The answer was lost and the value was not, or somebody wrote the same: the cells say so by themselves. */
  function check() {
    if (S.account?.email !== owner) { lost = []; stray = null; }
    if (busy) return; // a value that is on its way shows already, and is not saved yet
    const read = ENGINE.snapshot().unread === false;
    /* nobody knew if it was taken back, and by now the cells were read again */
    if (stray?.unknown && read) stray = null;
    lost = lost.filter(l => {
      const x = l.args.stop && !l.sure && read && byId(l.args.stop);
      if (x) { l.sure = true; return !Object.keys(l.args).every(k => k === 'stop' || k === 'answer' || x[k] === l.args[k]); }
      if (l.args.mark && !l.sure && read) { l.sure = true; return !l.args.keys.every(k => isMarked(l.args.mark, k) === l.args.on); }
      if (!l.args.writes || l.args.file !== U.xl.f || l.args.month !== U.xl.m) return true;
      return !l.args.writes.every(w => { const p = find(w.id); return p && same(at(p.r, p.c), w.text); });
    });
  }
  /* what the status line says instead of «כל שינוי נשמר» */
  function unsaved() {
    if (open?.refused) return 'הערך שבתא עוד לא נשמר' + (shut() ? `. ${open.over && !deaf.lost ? (finger ? '«סיום»' : 'Enter') + ' ישמור אותו בכל זאת. ' : ''}${wayIn()}` : '');
    if (!lost.length && stray) { const what = stray.name === 'sheetRedo' ? 'הביצוע החוזר' : 'הביטול'; return stray.unknown ? `לא ידוע אם ${what} נשמר` : `${what} לא נשמר`; }
    if (!lost.length) return '';
    if (LOCK.on()) return lost.length > 1 ? `${lost.length} שינויים לא נשמרו` : 'השינוי האחרון לא נשמר';
    const l = lost[0], w = l.args.writes, one = w?.length === 1 && oneLine(w[0].text);
    const what = lost.length > 1 ? `${lost.length} שינויים` : one ? `«${one}»` : w ? (w.length === 1 ? 'המחיקה של התא' : `השינוי של ${w.length} תאים`) : 'השינוי האחרון';
    const n = lost.length > 1 ? 'נשמרו' : w?.length === 1 && !one ? 'נשמרה' : 'נשמר';
    return (lost.every(l => l.sure) ? `${what} לא ${n}` : `לא ידוע אם ${what} ${n}`)
      + (lost.length === 1 && w?.length === 1 && l.sure ? ', ובתא מוצג מה שהיה בו' : '');
  }
  async function resend() {
    while (lost.length && !busy) { const l = lost[0], r = await send(l.name, l.args); if (!r.ok) { if (!r.unsaved && !r.cancelled) lost = lost.filter(x => x !== l); break; } }
    if (!lost.length && stray) return step(stray.name, stray.args);
    if (!lost.length && !saying) say('נשמר');
    XL.paintSel(); drain(!lost.length);
  }
  /* ---------- what was chosen left the table ---------- */
  /* Another device removed the customer whose cell was chosen, and sheet.js chose the title of the column instead. Nothing that is
     typed or pressed is taken until a cell is chosen, and an open menu closes: it was of that customer.
     While a change of the mover's own is on its way it waits: a date that was written moves its row, and then the next cell is chosen. */
  const WENT = 'האספקה עברה ליום', GONE = 'מה שסימנת השתנה או כבר לא בטבלה. לחץ על תא כדי להמשיך.';
  let away1 = false;
  function gone() { away1 = true; painter = null; closeMenu(); tellGone(); }
  function tellGone() {
    if (!away1 || waiting()) return false;
    away1 = false;
    const text = untaken(), now = saying && $('toast').querySelector('span')?.textContent || '', own = now.startsWith(WENT); // the mover wrote a date of another month
    deafen(false, true, true); deaf.gone = true;
    say([own ? now + '. לחץ על תא כדי להמשיך.' : GONE, text].filter(Boolean).join(' '));
    return true;
  }
  /* a cell was chosen, by the mouse or by a place that was looked for */
  function chosen() { away1 = false; if (deaf?.gone) deaf = null; }
  /* the open cell closed, and its row left while it was typed in */
  function closedOn(o) { if (xs() && XL.sheet() && o.f === U.xl.f && o.m === U.xl.m && pos().r === o.r && pos().c === o.c && at(o.r, o.c).id !== o.id && !find(o.id)) { go2(0, o.c); if (o.done) away1 = true; else gone(); } } // after a write the next cell is chosen in a moment, and drain() looks again
  /* The row of the open cell left while it was typed in, or while it was saved: what was typed belongs to nobody who is here. */
  function vanished(o, v) {
    o.done = null;
    if (open === o) close();
    if (!xs()) return mustSee(GONE_TEXT(v));
    if (!deaf?.gone) gone();
    if (v && v !== oneLine(o.raw)) sayMore(GONE_TEXT(v));
  }
  const GONE_TEXT = v => `«${v}» לא נכתב.`;
  /* The cells that were changed are chosen, where they are by now. */
  const back = g => { const ps = [spot(g.r1, g.c1), spot(g.r2, g.c2)]; return () => { const [p, q] = ps.map(x => find(x.id) ?? (x.id ? null : x)); if (p && q) go2(p.r, p.c, q.r, q.c); }; };

  /* Keys that came while a command was on its way, in their order. A refusal drops them: they were meant for what did not happen. */
  function drain(ok) {
    turn = false;
    if (away1 && tellGone()) return;
    if (!ok) return dropped();
    while (line.length && !busy && !open?.done && !moving) {
      const k = line[0], here = k => k.any || k.f === U.xl.f && k.m === U.xl.m;
      if (k.any) { line.shift(); k.run(); continue; }
      /* a question waits for an answer, or it is another screen: a key is never typed in a cell that it was not meant for */
      if (!xs()) return mustSee(untaken());
      if (!$('modal').hidden) return passed();
      /* the mover went to another sheet. What was meant for the one before is told, and what was done in this one goes on. */
      if (!here(k)) { const rest = line.filter(here); line = line.filter(k => !here(k)); mustSee(untaken()); line = rest; if (rest.length) deaf = null; continue; }
      if (open && k.run && !k.text) { const s = stop(); if (s === true) continue; if (s === false) passed(true); return; } // it ends the typing, as it always does
      /* a cell that is not in the table any more has no place: what stands there now is another one's */
      const to = k.press?.map(x => find(x.id) ?? (x.id ? null : x));
      if (to?.includes(null)) return passed();
      line.shift(); served++;
      if (to) { const [p, q] = to; go2(p.r, p.c, q.r, q.c); focusGrid(); }
      if (k.button) during(k.t, TOUCH[k.button]); else if (k.run) during(k.t, k.run); else { if (!open) during(k.t, () => key(k)); else if (during(k.t, () => edKey(k, true)) === false) { line.unshift(k); return passed(); } }
    }
  }
  const NOT_TAKEN = 'מה שהוקלד בזמן השמירה לא נכתב. לחץ על התא והקלד אותו שוב.', NOT_HEARD = 'מה שהוקלד עכשיו לא נכתב. לחץ על התא והקלד אותו שוב.', WRITES_OVER = 'התא השתנה בינתיים. כדי לשמור את מה שהקלדת בכל זאת, המתן רגע ולחץ על «סיום».', NOT_DONE = 'הפעולה שנבחרה בזמן השמירה לא בוצעה. אפשר לבחור אותה שוב.';
  /* What waited and has no place any more. A letter, a digit or a command among them is told, and the rest of the word that
     is still being typed is not taken either: it would open the cell that is selected now. */
  function passed(after) {
    const text = untaken();
    if (text) after ? sayMore(text) : say(text); // a refusal is on the screen, and has to be read first
  }
  function untaken() {
    const typed = line.some(k => k.key && !/^(Arrow|Home$|End$|Page|Tab$|Enter$|Escape$)/.test(k.key)), ran = line.some(k => k.run);
    if (line.some(isCopy)) uncopied = true;
    if (line.length) deafen(false, typed);
    line = [];
    return [ran && NOT_DONE, typed && NOT_TAKEN].filter(Boolean).join(' ');
  }
  const dropped = () => passed(true);
  /* Keys that were meant for something that did not happen are not taken, however slowly they come: the end of a number would be
     a number of its own in another cell. Each time that nothing is on the screen about it, it is told again. It ends when the mover shows that the screen was read: a press of the mouse, Esc, or
     after a rest a key that moves. word: a part of a word was not taken, and the Enter that ends it is not one of those.
     A refused cell is open with what was typed in it, and the next sum, which was meant for the next customer, would stand beside it. So there
     no rest is enough, and neither is a key that only moves: a press on the cell or on its line goes back into it, or F2. Enter and Tab send
     the same value once more, which also writes it over a value that came meanwhile. Esc gives it up. lost: another cell was pressed
     meanwhile, so the keys may be meant for that one, and only a press goes back.
     soft: it came back after the password of the sums, so there is no message that has to be read before Enter. */
  const DEAF = 1200;
  const isCopy = k => (k.ctrlKey || k.metaKey) && /^Key[CX]$/.test(k.code) || /^(copy|cut)$/.test(k.name);
  let uncopied = false; // a copy that was not taken: the next paste would bring what was copied before it, perhaps of another customer
  function deafen(soft, word = false, lost = deaf?.lost) { deaf = { soft, word, lost, gone: deaf?.gone, t: performance.now() }; }
  const shut = () => !!deaf && !!open && !open.done;
  const wayIn = () => 'לתיקון, לחץ על התא' + (deaf.lost || finger ? '.' : ' או על F2.');
  /* the mover goes back into the refused cell, and from now on it is typed in like any other */
  function goIn() { deaf = null; if (open.how === 'over') open.how = 'in'; XL.paintStatus(); }
  /* what the browser does itself also over a cell, such as printing and a larger page */
  const ITS_OWN = e => /^F([135-9]|1[12])$/.test(e.key) || (e.ctrlKey || e.metaKey) && !altGr(e) && /^(Key[JLNPSTW]|Digit\d|Minus|Equal|Numpad.*)$/.test(e.code);
  function unheard(e) {
    if (!deaf || /^(Control|Shift|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) return false;
    if (e.key === 'Escape') { deaf = null; return false; }
    if (deaf.gone) { e.preventDefault(); if (isCopy(e)) uncopied = true; say(GONE); return true; }
    const inside = shut(); if (inside && ITS_OWN(e)) return true;
    /* on a phone only «סיום» writes over what came meanwhile, as the status line says */
    if (inside && finger && open.over && !deaf.lost && e.key === 'Enter' && e.by !== 'done') { e.preventDefault(); deaf.t = performance.now(); say(WRITES_OVER); return true; }
    const t = performance.now(), rest = deaf.soft || t - deaf.t >= DEAF, moves = /^(Enter|Tab|Arrow|Home$|End$|Page|F\d|ContextMenu)/.test(e.key);
    const command = (e.ctrlKey || e.metaKey) && !altGr(e) && e.code !== 'KeyV';
    deaf.t = t; deaf.soft = false;
    if (inside) {
      if (rest && !deaf.lost && e.key === 'F2') { e.preventDefault(); goIn(); return true; }
      if (rest && !deaf.lost && !deaf.word && /^(Enter|Tab)$/.test(e.key)) { deaf = null; return false; }
    } else if (rest && command && deaf.word && !deaf.lost) return false; // it is done, and the rest of the word still has no place
    else if (rest && (command && !deaf.lost || !deaf.word && moves)) { deaf = null; return false; }
    e.preventDefault();
    if (isCopy(e)) uncopied = true;
    if (moves) deaf.word = false;
    else if (!command) { deaf.word = true; sayMore(NOT_HEARD); } // every key renews the time that it stays
    if (inside && e.key === 'F2') sayMore(wayIn()); else if (open?.refused && !saying) say(unsaved());
    return true;
  }
  const waiting = () => !!(busy || open?.done || turn || moving);
  let served = 0, moving = false; // served: how many had their turn. moving: a cell that did not change closes at once, and the next key belongs to the cell after it
  /* While the line is typed in, the place in its text is the true one, and the field of the cell follows it. */
  const mark = (to, from) => to.setSelectionRange(from.selectionStart, from.selectionEnd);
  const inBar = () => open?.how === 'bar' ? $('xfx') : null;
  /* The table does not move under the hand. A cell is brought into sight only for a key that came after the last time that the mouse
     moved over the table or scrolled it: else the press that is on its way would land on another row, which is another customer.
     turnOf: when the key came whose turn it is now. */
  let handAt = 0, turnOf = 0, hand = null;
  const came = () => turnOf || performance.now(), sight = t => ({ scroll: t >= handAt });
  const during = (t, fn) => { const old = turnOf; turnOf = t; try { return fn(); } finally { turnOf = old; } };
  for (const n of ['mousemove', 'mousedown', 'wheel', 'touchstart', 'touchmove']) document.addEventListener(n, e => {
    /* the browser also says that the mouse moved when the table moved under it */
    const now = e.screenX + ' ' + e.screenY; if (n === 'mousemove' && now === hand) return;
    if (/^mouse/.test(n)) hand = now;
    if (xs()?.contains(e.target)) handAt = performance.now();
  }, { capture: true, passive: true });

  /* ---------- the mouse while the table saves, and right after it moved ---------- */
  /* Keys wait in line, and a press of the mouse does not. A press on a cell chooses it at once, also while the cell before it is on its
     way. When keys still wait for the cell that is chosen now, or when the place that was pressed is not what it was a moment ago, the
     press is not taken and that is told: nobody knows any more which customer it was meant for. Then nothing that is typed is written,
     and the line and the strip take no press, until a cell is pressed. */
  const NOT_YET = 'הטבלה עוד שומרת, ולכן הלחיצה לא נקלטה. לחץ שוב.', IT_MOVED = 'הטבלה זזה באותו רגע, ולכן הלחיצה לא נקלטה. לחץ שוב.', BACK = 'התא שנבחר הוא לא זה שלחצת עליו. לחץ קודם על התא הנכון.';
  const AIM = 400; // ms. What came under the mouse later than that was seen before it was pressed
  let going = null, hands = 0, now = null, was = null, movedAt = 0, byHand = false, off = 0;
  /* What stands where: the rows and the columns of the table, the buttons of the strip, and the line, which is of the cell that is chosen. */
  function places() {
    const box = (el, k) => { const b = el.getBoundingClientRect(); return [k, b.left, b.top, b.right, b.bottom]; }, stop = cur().stop ?? '';
    const rows = [...$('xg').querySelectorAll('tbody tr')].map((tr, r) => box(tr, XL.sheet().rows[r]?.cells.find(x => x.id)?.id ?? r)), cols = [...$('xg').querySelectorAll('thead th')].map((th, c) => box(th, c));
    return { sheet: U.xl.f + U.xl.m, rows, cols, strip: [...$('xctx').querySelectorAll('button,label')].map(b => box(b, [stop, b.dataset.x, b.dataset.v].join('|'))), line: cur().id ?? '' };
  }
  const under = (list, e) => list.find(([, l, t, r, b]) => e.clientX >= l && e.clientX < r && e.clientY >= t && e.clientY < b)?.[0];
  const underRow = (p, e) => p.rows.find(([, , t, , b]) => e.clientY >= t && e.clientY < b)?.[0], underCol = (p, e) => p.cols.find(([, l, , r]) => e.clientX >= l && e.clientX < r)?.[0];
  const placeOf = (p, e, where) => where === 'line' ? p.line : where === 'strip' ? under(p.strip, e) : underRow(p, e) + '|' + underCol(p, e);
  /* self: it moved by itself, and the hand did not do it */
  function settle(self) {
    if (!xs() || !XL.sheet()) { now = was = null; return; }
    const p = places(), t = performance.now();
    if (now && JSON.stringify(p) === JSON.stringify(now)) return;
    if (!self || now?.sheet !== p.sheet) was = null; else { if (!was || t - movedAt > AIM) was = now; movedAt = t; }
    now = p;
  }
  document.addEventListener('scroll', e => { if (e.target === xs()) settle(false); }, true);
  addEventListener('resize', () => settle(false));
  function refuse(e, text) {
    e.preventDefault(); e.stopPropagation(); off = performance.now(); say(text);
    if (/^(copy|cut)$/.test(e.target.closest?.('#xrib [data-x]')?.dataset.x)) uncopied = true;
  }
  document.addEventListener('mousedown', e => {
    const where = !xs() || !XL.sheet() ? null : e.target.id === 'xfx' ? 'line' : e.target.closest?.('#xctx') ? (e.target.closest('button,label') ? 'strip' : null) : e.target.closest?.('#xrib [data-x]') ? 'ribbon' : e.target.closest?.('#xg,#xed,#xhd') ? 'cell' : null;
    off = 0;
    if (!where) {
      /* a finger that is still in the middle of typing did not read the screen: a button that just went away is not a sign that it did */
      if (!deaf?.lost && !(finger && deaf && (e.target.closest?.('[data-xt]') || performance.now() - deaf.t < DEAF))) deaf = null;
      return;
    }
    if (e.target !== $('xed') || open?.done) {
      const text = where !== 'cell' && deaf?.lost ? (deaf.gone ? GONE : BACK) : where === 'ribbon' ? '' : waiting() && (line.length || where === 'line' || where === 'strip' && going) ? NOT_YET
        : was && performance.now() - movedAt < AIM && placeOf(was, e, where) !== placeOf(now, e, where) ? IT_MOVED : '';
      if (text) {
        refuse(e, text);
        if (where !== 'strip' && !deaf?.gone) deafen(false, true, where === 'cell' || deaf?.lost);
        return;
      }
    }
    if (shut() && (e.target === ed || where === 'line')) goIn(); else deaf = null;
    if (where === 'cell') { going = was = null; hands++; } // what is on its way does not take the choice back, and what is chosen now was seen
  }, true);
  /* What moves at once with a press or a key is the mover's own doing. What comes after a save is not. */
  const own = () => { byHand = true; setTimeout(() => { byHand = false; }, 0); };
  for (const n of ['mousedown', 'click', 'keydown']) addEventListener(n, own, true);
  /* the rest of a press that was not taken */
  for (const n of ['click', 'dblclick', 'contextmenu']) document.addEventListener(n, e => {
    if (off && (n === 'contextmenu' || e.detail) && e.target.closest?.('#xg,#xed,#xhd,#xctx,#xfx,#xrib')) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  /* a button of the strip that was drawn again between the press and its end has no click of its own */
  let pressedOn = null;
  document.addEventListener('mousedown', e => { pressedOn = e.target.closest?.('#xctx button,#xctx label') ?? null; }, true);
  document.addEventListener('mouseup', () => { const b = pressedOn; pressedOn = null; if (b && !b.isConnected && !off) say(NOT_DONE); }, true);

  const spot = (r, c) => ({ id: at(r, c).id, r, c });
  /* A command that was chosen meanwhile, for the cells that are chosen now. By their ids: the rows may move until its turn comes. */
  function wait(run, name) {
    const g = pos();
    line.push({ run, name, t: performance.now(), press: [spot(g.r, g.c), spot(g.r2, g.c2)], f: U.xl.f, m: U.xl.m });
  }
  /* Ctrl+V keeps its place in the line, and the text comes from the browser right after it. What was copied in the line itself is not
     in the clipboard yet, and is taken from here. */
  const isPaste = e => (e.ctrlKey || e.metaKey) && !e.shiftKey && !altGr(e) && e.code === 'KeyV';
  let pasting = null;
  function laterPaste() {
    const own = line.some(isCopy), k = { text: true, t: performance.now(), f: U.xl.f, m: U.xl.m, got: null };
    k.run = () => {
      if (!open) return paste(own ? null : k.got);
      if (uncopied) { uncopied = false; return say(OLD_COPY); }
      const text = own ? taken?.flat().join(' ') : k.got; // the frame around what was copied is gone when a cell opens
      if (text == null) return say(NOT_DONE); // nothing came: what is in the cell is not erased for it
      const b = inBar(); if (b) mark(ed, b);
      ed.setRangeText(oneLine(text), ed.selectionStart, ed.selectionEnd, 'end'); ed.dispatchEvent(new Event('input')); if (b) mark(b, ed);
    };
    line.push(k); pasting = k; // also when the text is not taken from there: the browser must not write it into the cell that is being saved
  }
  /* After «סיום» there is no next cell for a digit, and a correction meant what is being saved: neither goes to a cell that nobody chose for it */
  function nowhere(e) {
    const back = /^(Backspace|Delete)$/.test(e.key), last = line.findLast(k => k.button)?.button;
    if (!finger || !back && !((last ? /^(done|cancel)$/.test(last) : open?.ends) && [...e.key].length === 1)) return false;
    e.preventDefault();
    if (back) untaken(); // half of a number would stay without its correction
    deafen(false, true); sayMore(NOT_TAKEN);
    return true;
  }
  /* While a sum is saved the cell stays where it is, and a finger presses the same button again. It is one press: a second one would go
     over the next customer. k: the button, and Enter of the phone's keyboard is «למטה». When another cell was pressed meanwhile (hands),
     it is of that cell and not a second one. */
  const ONCE = 'לחיצה אחת מספיקה, ולכן השנייה לא נספרה.';
  function again2(k) {
    const l = line.at(-1), was = l ? { by: l.button ?? (l.key === 'Enter' ? 'down' : ''), hands: l.hands } : open?.done ? open : null;
    if (!finger || was?.by !== k || was.hands !== hands) return false;
    say(ONCE); return true;
  }
  const later = e => { if (/^(Control|Shift|Alt|AltGraph|Meta|CapsLock)$/.test(e.key) || nowhere(e)) return; if (e.key === 'Enter' && !e.shiftKey && again2('down')) return e.preventDefault(); if (isPaste(e)) return laterPaste(); e.preventDefault(); line.push({ again: true, hands, t: performance.now(), f: U.xl.f, m: U.xl.m, key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, gr: altGr(e), preventDefault() {}, stopPropagation() {} }); };
  /* Bold, italic and underline are of a whole cell. While a cell is open the browser would open its own window for some of them. */
  const LOOK_KEY = e => (e.ctrlKey || e.metaKey) && !e.shiftKey && !altGr(e) && /^Key[BIU]$/.test(e.code);
  /* AltGr reaches the page as Ctrl+Alt, and it types: ₪ on a Hebrew keyboard */
  /* On a Mac, Option with a digit is a shortcut here, and some browsers call Option AltGr. Elsewhere AltGr writes, such as ₪. */
  const MAC = /Mac/.test(navigator.platform), DIGIT = /^(Digit|Numpad)[0-6]$/;
  const altGr = e => e.gr ?? !!(!(MAC && e.altKey && DIGIT.test(e.code)) && (e.getModifierState?.('AltGraph') || (e.ctrlKey && e.altKey)));

  /* Several cells, all of them or none. ps: [{cell, r, c, v}] */
  async function writeMany(ps) {
    if (!ps.length) return true;
    const w = where(), t = came(), r = await send('cells', { ...w, writes: ps.map(p => ({ id: p.cell.id, text: valueFor(p.cell, p.c, p.v), was: rawOf(p.cell) })) });
    if (!r.ok && r.id && !r.unsaved && still(w)) { const p = ps.find(p => p.cell.id === r.id), s = pos(); const q = p && find(p.cell.id); if (q) { const far = picked().every(x => ps.every(p => p.cell.id !== x.cell.id)); XL.select(q.r, q.c, q.r, q.c, sight(t)); if (far) deafen(false, false, true); } }
    return r.ok;
  }
  const truthy = t => t !== '' && !/^(לא|no|0|x|-|false)$/i.test(t);
  const method = t => t && METHODS.find(m => m.startsWith(t));
  function valueFor(cell, c, v) {
    const t = oneLine(v);
    if (cell.num && /^₪?\s*-$/.test(t)) return ''; // Excel's accounting format shows a sum of nothing as ₪ -
    return cell.k === 'sent' ? (truthy(t) ? '✓' : '') : isMethod(cell, c) ? method(t) ?? t : t;
  }

  /* ---------- the open cell ---------- */
  /* one field for the life of the page: it takes the place of the one that sheet.js drew, also after the screen was drawn again */
  const ed = document.createElement('textarea');
  ed.className = 'xed'; ed.id = 'xed'; ed.rows = 1; ed.autocomplete = 'off'; ed.spellcheck = false; ed.setAttribute('aria-label', 'עריכת תא');
  for (const n of ['mousedown', 'dblclick', 'contextmenu', 'mouseover']) ed.addEventListener(n, e => e.stopPropagation());
  ed.addEventListener('mousedown', e => { if (open?.done && !e.button) { e.preventDefault(); go2(open.r, open.c); focusGrid(); } });
  ed.addEventListener('dblclick', e => { if (open?.done) { e.preventDefault(); dbl(open.r, open.c); } });
  ed.addEventListener('keydown', e => edKey(e));
  ed.addEventListener('input', () => { if (open?.refused) { open.refused = open.over = false; XL.paintStatus(); } const b = $('xfx'); if (b) b.value = ed.value; size(); });
  ed.addEventListener('blur', () => setTimeout(left, 0));
  /* the keyboard went to another part of the page: what was typed is written */
  function left() { const a = document.activeElement; if (open && !open.done && a !== ed && a?.id !== 'xfx' && $('modal').hidden && !(open.over && a && a !== document.body)) stop(); }

  function size() {
    ed.style.width = '0px'; ed.style.height = '0px';
    ed.style.width = Math.max(+ed.dataset.w, ed.scrollWidth + 8) + 'px';
    ed.style.height = Math.max(+ed.dataset.h, ed.scrollHeight + 2) + 'px';
  }
  const onSheet = () => !!open && open.f === U.xl.f && open.m === U.xl.m;
  /* puts the field on its cell, also after the table was drawn again or the row of the cell moved */
  function show() {
    if (!xs() || !open || !XL.sheet()) return;
    if (!onSheet()) { ed.style.display = 'none'; return; }
    if (at(open.r, open.c).id !== open.id) { const p = find(open.id); if (!p) return; Object.assign(open, p); if (!open.done) go2(p.r, p.c); } // on its way, another cell may be selected by now
    const td = XL.td(open.r, open.c); if (!td) return;
    if ($('xed') !== ed) {
      const i = ed.selectionStart, j = ed.selectionEnd;
      $('xed').replaceWith(ed); ed.setSelectionRange(i, j);
      /* the whole screen was drawn again in the middle of the typing, and it gave the keyboard to the table. What waited in line may be
         typed before the field has it back, so the place in the text is the one of that moment. */
      queueMicrotask(() => { if (!open || open.done || !$('modal').hidden) return; if (open.how === 'bar') { const b = $('xfx'); b.focus(); b.value = ed.value; mark(b, ed); } else { const a = ed.selectionStart, b = ed.selectionEnd; ed.focus({ preventScroll: true }); ed.setSelectionRange(a, b); } });
    }
    const css = getComputedStyle(td), b = XL.place(ed, open.r, open.c, open.r, open.c);
    ed.style.fontWeight = css.fontWeight; ed.style.fontSize = PHONE.matches ? Math.max(16, parseFloat(css.fontSize)) + 'px' : css.fontSize; // an iPhone enlarges the page around smaller letters
    ed.dataset.w = b.w + 3; ed.dataset.h = b.h + 3; ed.style.display = 'block'; size();
  }
  function find(id, is = cell => cell.id === id) {
    const rows = XL.sheet().rows;
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].cells.length; c++) if (id && is(at(r, c), c)) return { r, c };
    return null;
  }
  function start(how, first) {
    if (LOCK.on()) { LOCK.ask(); return false; }
    const s = pos(), cell = at(s.r, s.c);
    if (!canType(cell, s.c)) { say(NOT_HERE); return false; }
    if (s.r !== s.r2 || s.c !== s.c2) go2(s.r, s.c);
    forget();
    open = { f: U.xl.f, m: U.xl.m, r: s.r, c: s.c, id: cell.id, stop: cell.stop, raw: rawOf(cell), how, done: null };
    ed.value = first ?? open.raw; if (finger || ed.inputMode) ed.inputMode = finger ? padOf(cell, s.c) : '';
    show();
    if (how !== 'bar') ed.focus({ preventScroll: true });
    ed.setSelectionRange(finger && first == null ? 0 : ed.value.length, ed.value.length); // under a finger all of it is chosen, as in the app
    const b = $('xfx'); if (b && b.value !== ed.value) b.value = ed.value;
    XL.paintStatus();
    return true;
  }
  /* The keyboard goes back to the table in the same moment: a key that comes before the rest is done would go to a field that is not
     on the screen, and be lost without a word. */
  function away() { open = null; ed.style.display = 'none'; if (document.activeElement === ed || document.activeElement?.id === 'xfx') focusGrid(); }
  function close() {
    const o = open;
    away(); ed.value = '';
    if (o) closedOn(o);
    if (xs() && XL.sheet()) { $('xfx').value = rawOf(cur()); XL.paintStatus(); }
  }
  const cancel = () => { if (open?.done) return; close(); focusGrid(); };
  /* something is typed in the open cell, and it was not sent yet */
  const typed = () => !!open && !open.done && oneLine(ed.value) !== oneLine(open.raw) && !!(oneLine(ed.value) || !ed.value);

  /* Writes the open cell. true: written, or there was nothing to write. false: refused, and the cell is open again.
     Nothing open answers at once; else it is a promise, and a second call gets the same one. */
  function stop(meant) {
    if (!open) return true;
    if (open.done) return open.done;
    if (rawNow(open) === null) { vanished(open, oneLine(ed.value)); return false; }
    /* Somebody wrote another value here, and it was told a moment ago. Only Enter or Tab writes over it, never a press elsewhere. */
    if (open.over && !meant) return refused(open, ed.value, true);
    const v = oneLine(ed.value);
    /* A Space alone is a slip, such as a second one after a button of the ribbon, and not the way to erase. */
    if (v === oneLine(open.raw) || !v && ed.value) { close(); return true; }
    open.done = commit(open, v, at(open.r, open.c));
    /* until what waits has its turn, a new key or press goes behind it and not before it */
    open.done.then(ok => { turn = line.length > 0; setTimeout(() => drain(ok), 0); });
    return open.done;
  }
  async function commit(o, v, cell) {
    await null; // o.done is in its place before anything answers
    const c = o.c, stopId = o.stop; // never by the place: another customer may stand there by now
    let r;
    if (isMethod(cell, c, o.f)) {
      const m = method(v), now = rawNow(o);
      if (m && now != null && now !== o.raw && method(now) !== m) { say('הפרט הזה השתנה בינתיים. בדוק ונסה שוב.'); r = { ok: false }; }
      else if (m) r = await send('payment', { stop: stopId, method: m }); else { say(METHOD_T); r = { ok: false }; }
    } else r = await send('cells', { file: o.f, month: o.m, writes: [{ id: o.id, text: valueFor(cell, c, v), was: o.raw }] });
    if (!r.ok && !r.unsaved && (r.locked || LOCK.on())) return refused(o, v);
    /* not saved: the cell shows what is true, and what was typed waits in the status line */
    if (r.ok || r.cancelled || r.unsaved) {
      if (r.ok) { last = { v }; if (!r.message || cell.k === 'date') note(o, cell, stopId); }
      if (open === o) close();
      if (r.unsaved) deafen(); // what is typed on would write over what was just told
      return r.ok;
    }
    return refused(o, v);
  }
  /* the note of the mockup: where else the same change shows */
  function note(o, cell, id) {
    if (deaf || saying && $('toast').textContent.startsWith(ONCE)) return; // a press or a key was not taken, and that has to be read first
    if (cell.k === 'date') { const x = byId(id); if (x) say(WENT + ' ' + dd(x.day) + ' בכל הטבלאות'); }
    else if (o.f === 'cust' && id && o.c === 4) { const x = byId(id); if (x) say(x.paid ? 'עודכן גם ב«תזרים»' : S.debts.some(d => d.stop === id) ? 'עודכן גם ב«גבייה»' : S.days[x.day]?.state === 'closed' ? 'הסכום נשמר' : 'הסכום נשמר. הוא ייכנס ל«גבייה» כשהיום ייסגר.'); }
  }
  /* A refused value stays where it was typed. When the person already went to another screen or sheet, the way back is one click. */
  function refused(o, v, again) {
    if (!LOCK.on() && rawNow(o) === null) { vanished(o, v); return false; }
    o.done = null; o.refused = true; o.ends = false;
    /* the refusal said what is in the cell by now, so the next try is over that */
    if (!LOCK.on()) {
      const now = rawNow(o) ?? o.raw;
      if (now !== o.raw) o.over = true;
      o.raw = now;
    }
    if (!again && !(o.over && LOCK.on())) o.said = $('toast').querySelector('span')?.textContent ?? '';
    /* while the sums are locked it is not shown again: it waits under the password */
    if (LOCK.on()) { dropped(); if (open === o) close(); LOCK.hold(() => backTo(o, v, true)); return false; }
    if (open === o && route() === 'tables' && xs() && XL.sheet() && onSheet()) {
      /* it goes back to the refused cell from the one that was pressed, meanwhile or now */
      const p = pos(), lost = again || !(p.r === o.r && p.c === o.c);
      deafen(false, false, lost); // what is typed on was meant for the cell that was gone to, and would stand beside the refused value
      ed.value = v; show(); XL.select(o.r, o.c, o.r, o.c, { scroll: true });
      const b = $('xfx'); if (b) b.value = v;
      if (o.how === 'bar') b?.focus(); else ed.focus({ preventScroll: true });
      state(); XL.paintStatus();
      if (again) say(o.said); // it went away by now
      return false;
    }
    if (open === o) away();
    say(o.said, { label: 'חזרה לתא', run: () => backTo(o, v) });
    return false;
  }
  /* null: its row is not in the table any more. undefined: the table is not here to ask. */
  const rawNow = o => { const s = ENGINE.sheet(o.f, o.m); if (!s?.rows) return; for (const row of s.rows) for (const x of row.cells) if (x.id === o.id) return rawOf(x); return null; };
  /* held: it was refused, and nobody asked for it back: it comes by itself after the password */
  function backTo(o, v, held) {
    deaf = null;
    U.xl = { ...U.xl, f: o.f, m: o.m, r: o.r, c: o.c, r2: o.r, c2: o.c };
    go('tables');
    setTimeout(() => {
      if (route() !== 'tables') return;
      const p = find(o.id); if (!p) { go2(0, o.c); return gone(); } // the row left, and another customer stands there
      XL.select(p.r, p.c, p.r, p.c, { scroll: true });
      if (start('in')) { open.raw = o.raw; if (o.over) Object.assign(open, { over: true, refused: true, said: o.said }); ed.value = v; size(); const b = $('xfx'); if (b) b.value = v; if (held) { open.refused = true; deafen(!o.over); XL.paintStatus(); if (o.over) say(o.said); } }
    }, 50);
  }
  /* The sums were locked (lock.js): nothing typed stays on the page. What was typed and not written comes back with the function
     that this gives. A write that is on its way ends by itself, and when it is refused commit() has the text and hands it over. */
  function hold() {
    const b = $('xfx'), o = open, v = ed.value;
    if (b && document.activeElement === b) focusGrid();
    if ($('xfind')) { $('xfind').value = ''; $('xfindn').textContent = ''; }
    mustSee(untaken());
    if (!o) return null;
    close();
    return o.done || oneLine(v) === oneLine(o.raw) ? null : () => backTo(o, v, o.refused);
  }
  async function writeAndMove(dr, dc) {
    /* the cell that the mover goes to, by its id: a date that was written moves its row, and the others close over its place */
    const t = came(), o = open, r = o.r + dr, c = o.c + dc, next = r >= 0 && c >= 0 && r <= lastRow() && c <= lastCol() && at(r, c).id, done = stop(true); going = o; moving = true;
    let ok; try { ok = await done; } finally { moving = false; }
    const chosen = going !== o; // the mover pressed another cell meanwhile, and stays there
    if (!chosen) going = null;
    if (ok && !xs()) return; // the person signed out meanwhile
    if (ok) {
      /* The mover went on to another sheet or to a field, such as the search: the keyboard stays there. */
      const a = document.activeElement, away = a && a !== document.body && a !== ed && a.id !== 'xfx' && !xs().contains(a) && a.matches('input,select,textarea');
      if (away) return passed();
      if (o.f !== U.xl.f || o.m !== U.xl.m) return drain(ok);
      /* from the cell that was written, wherever the selection is by now */
      const p = at(o.r, o.c).id === o.id ? o : find(o.id) ?? o, to = next && find(next);
      if (!chosen) focusGrid(); if (!chosen) during(t, () => { if (to) sel(to.r, to.c); else if (!next || find(o.id)) sel(p.r + dr, p.c + dc); });
    } else if (!open) focusGrid();
    drain(ok);
  }

  /* what comes without a key of its own, such as a paste from the menu of the browser */
  document.addEventListener('beforeinput', e => {
    if (e.defaultPrevented || !shut() || e.target !== ed && e.target.id !== 'xfx' || /^insert(LineBreak|Paragraph)$/.test(e.inputType)) return;
    unheard({ key: 'Unidentified', preventDefault: () => e.preventDefault() });
  });
  const ARROW = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, 1], ArrowRight: [0, -1] };
  /* again: a key that waited in line, so the browser does not type it by itself any more */
  function edKey(e, again) {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') return; // the search of the sheet, in sheet.js
    e.stopPropagation();
    if (e.isComposing || !open || unnamed(e)) return;
    if (LOOK_KEY(e) || MAC && e.altKey && !e.ctrlKey && !e.metaKey && DIGIT.test(e.code)) return e.preventDefault(); // Option writes a sign there
    if (!again && unheard(e)) return;
    if (waiting()) return later(e);
    const ar = ARROW[e.key], sh = e.shiftKey;
    if (e.key === 'Enter') { e.preventDefault(); if (finger && !again && !sh) goOn(1, 0); else { if (!sh) Object.assign(open, { by: 'down', hands }); writeAndMove(sh ? -1 : 1, 0); } }
    else if (e.key === 'Tab') { e.preventDefault(); writeAndMove(0, sh ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    else if (e.key === 'F2') { e.preventDefault(); open.how = 'in'; }
    /* Backspace, and then Ctrl+Z as in Excel: the cell has what it had, and is not left open and empty */
    else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !sh && ed.value === '' && open.how === 'over') { e.preventDefault(); cancel(); }
    else if (ar && open.how === 'over' && !sh && !e.ctrlKey && !e.metaKey) { e.preventDefault(); writeAndMove(...ar); }
    else if (again) return replay(e);
  }
  /* What the browser does in a field by itself. false: a key that is not done here, and then nothing after it is done either:
     the digits would stand beside what they were meant to replace. */
  function replay(e) {
    const b = inBar(); if (b) mark(ed, b);
    const i = ed.selectionStart, j = ed.selectionEnd, n = ed.value.length, mod = (e.ctrlKey || e.metaKey) && !altGr(e), plain = !mod && !e.altKey && !e.shiftKey;
    if (e.key.length === 1 && !mod && (altGr(e) || !e.altKey)) ed.setRangeText(e.key, i, j, 'end');
    else if (mod && !e.shiftKey && e.code === 'KeyA') ed.setSelectionRange(0, n);
    else if (plain && e.key === 'Backspace') ed.setRangeText('', i === j ? Math.max(0, i - 1) : i, j, 'end');
    else if (plain && e.key === 'Delete') ed.setRangeText('', i, i === j ? Math.min(n, j + 1) : j, 'end');
    else if (plain && e.key === 'Home') ed.setSelectionRange(0, 0);
    else if (plain && e.key === 'End') ed.setSelectionRange(n, n);
    else return false;
    ed.dispatchEvent(new Event('input')); if (b) mark(b, ed);
  }

  /* ---------- the line above the table ---------- */
  document.addEventListener('focusin', e => {
    if (e.target.id !== 'xfx') return;
    if (LOCK.on()) { e.target.readOnly = true; return; } // the line shows the cell, and nothing is typed
    const s = pos(), yes = open ? !open.done : canType(at(s.r, s.c), s.c);
    e.target.readOnly = !yes;
    if (!yes) return;
    if (open) open.how = 'bar'; else start('bar');
  });
  document.addEventListener('input', e => { if (e.target.id === 'xfx' && open) { ed.value = e.target.value; mark(ed, e.target); if (open.refused) { open.refused = open.over = false; XL.paintStatus(); } size(); } });
  document.addEventListener('selectionchange', () => { const b = inBar(); if (b && !open.done && document.activeElement === b && b.value === ed.value) mark(ed, b); });
  document.addEventListener('keydown', e => {
    if (e.target.id !== 'xfx') return;
    e.stopImmediatePropagation();
    if (e.isComposing || unnamed(e)) return;
    if (LOOK_KEY(e)) return e.preventDefault();
    if (unheard(e)) return;
    if (waiting()) return later(e);
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); const d = e.shiftKey ? -1 : 1; if (open && finger && e.key === 'Enter' && d > 0) goOn(1, 0); else if (open) e.key === 'Enter' ? writeAndMove(d, 0) : writeAndMove(0, d); else focusGrid(); }
    else if (e.key === 'Escape') { e.preventDefault(); if (open) cancel(); else focusGrid(); }
  }, true);
  document.addEventListener('focusout', e => { if (e.target.id === 'xfx') setTimeout(left, 0); });

  /* ---------- a finger on a phone ---------- */
  /* finger: the last press was one. A tap comes as a press of the mouse too, so it chooses a cell like the mouse, with all that guards it.
     What is only here: the second tap opens, buttons end the typing, and the keyboard of the screen, that says what it writes and
     often not which key was pressed. */
  let finger = false, putBack = null;
  document.addEventListener('DOMContentLoaded', () => PHONE.addEventListener('change', () => { finger &&= PHONE.matches; })); // mobile.js comes later
  document.addEventListener('pointerdown', e => { finger = e.pointerType !== 'mouse' && PHONE.matches; }, true);
  const unnamed = e => finger && (e.key === 'Unidentified' || e.keyCode === 229); // what it writes comes in beforeinput
  /* digits and a point for a sum and for a date, as in the app */
  const padOf = (cell, c) => cell.num || cell.k === 'sum' || cell.k === 'date' ? 'decimal' : U.xl.f === 'cust' && c === 3 && cell.stop ? 'tel' : 'text';
  function tap(r, c) {
    const s = pos(); if (open || s.r !== r || s.c !== c) return;
    if (waiting()) return say(NOT_YET); // the keyboard comes up only for the press itself, so nothing waits here
    openHere();
  }
  const openHere = () => isMethod(cur(), pos().c) && !LOCK.on() ? methodMenu() : inside();
  /* the four words, instead of typing one of them */
  function methodMenu() {
    const x = cur(), was = rawOf(x);
    pop('<div class="ph2">אמצעי תשלום</div>' + METHODS.map(m => mi('methodof', was === m ? 'check' : '', m, '', esc(JSON.stringify([x.id, was, m])))).join(''), spotOf()[0]);
  }
  function methodOf(v) {
    const [id, was, m] = JSON.parse(v), x = cur();
    if (x.id !== id || rawOf(x) !== was) return say('הפרט הזה השתנה בינתיים. בדוק ונסה שוב.');
    return pay({ method: m });
  }
  /* «הבא» goes over the cells that can be filled as they are read, and «למטה» down the column */
  function nextFrom(down) {
    const { rows, columns } = XL.sheet(), o = open ?? pos(), fits = (r, c) => canType(at(r, c), c) && at(r, c).k !== 'sent';
    if (down) { for (let r = o.r + 1; r < rows.length; r++) if (fits(r, o.c)) return [r - o.r, 0]; return null; }
    for (let r = o.r, c = o.c + 1; r < rows.length; r++, c = 0) for (; c < columns.length; c++) if (fits(r, c)) return [r - o.r, c - o.c];
    return null;
  }
  /* Writes, goes on, and opens the cell that it went to. The keyboard stays: the next field takes it in the moment that this one leaves it. */
  async function goOn(dr, dc, by = 'down') {
    if (!open || open.done) return;
    const { f, m } = open, before = served, to = at(open.r + dr, open.c + dc), id = (dr || dc) && canType(to, open.c + dc) && to.k !== 'sent' && to.id;
    open.ends = !id; Object.assign(open, { by, hands });
    await writeAndMove(dr, dc);
    if (!id || open || deaf || before !== served || line.length || waiting() || f !== U.xl.f || m !== U.xl.m || cur().id !== id || document.activeElement !== xs() || !$('modal').hidden || !$('pop').hidden) return;
    openHere();
  }
  function onward(down) {
    const next = nextFrom(down), d = next ?? [0, 0];
    if (!next && line.length) mustSee(untaken()); // there is no other cell for what was typed after it
    if (open) return goOn(...d, down ? 'down' : 'next');
    /* it waited in line, and nothing was typed before it */
    const s = pos(); sel(s.r + d[0], s.c + d[1]); if (!line.length) openHere();
  }
  /* A button waits in the same line as the digits around it: without it two sums would become one. When a part of what was typed was
     not taken, a button does not write the rest. */
  function button(k) {
    if (!/^(cancel|done|next|down)$/.test(k)) return TOUCH[k]();
    if (deaf && (waiting() || !open)) { untaken(); deafen(false, true); return say(NOT_TAKEN); }
    if (unheard({ key: k === 'cancel' ? 'Escape' : 'Enter', code: '', by: k, preventDefault() {} })) return say(shut() && open.over && !deaf.lost ? WRITES_OVER : NOT_HEARD);
    if (waiting() && again2(k)) return;
    if (waiting()) return line.push({ button: k, hands, key: 'Enter', code: '', t: performance.now(), f: U.xl.f, m: U.xl.m });
    if (open) TOUCH[k]();
  }
  const TOUCH = {
    cancel: () => { if (open) cancel(); }, done: () => goOn(0, 0, 'done'), next: () => onward(), down: () => onward(true),
    found: () => XL.seek(1), nofind: () => { $('xlp').classList.remove('finding'); $('xfind').value = ''; XL.seek(); focusGrid(); },
  };
  document.addEventListener('mousedown', e => { if (e.target.closest?.('[data-xt]')) e.preventDefault(); }); // the keyboard stays where it is
  document.addEventListener('click', e => { const b = e.target.closest?.('[data-xt]'); if (b && xs()) button(b.dataset.xt); });
  document.addEventListener('click', e => { if (e.target.id === 'xfx' && finger && LOCK.on()) LOCK.ask(); });
  /* While the cell is on its way, or after a refusal, a letter waits or is told exactly like a key of a real keyboard. What cannot
     be stopped, such as a word that the keyboard is still completing, is taken out again and told. */
  document.addEventListener('beforeinput', e => {
    putBack = null;
    if (!finger || !open || e.target !== ed && e.target.id !== 'xfx') return;
    const enter = /^insert(LineBreak|Paragraph)$/.test(e.inputType);
    const keys = (enter ? ['Enter'] : e.inputType === 'insertText' && e.data ? [...e.data] : e.inputType === 'deleteContentBackward' ? ['Backspace'] : ['Unidentified']).map(key => ({ key, code: '', preventDefault() {} }));
    if (!deaf && !waiting()) { if (enter) { e.preventDefault(); goOn(1, 0); } return; }
    const no = unheard(keys[0]);
    if (!no && !waiting()) { if (enter) { e.preventDefault(); goOn(1, 0); } return; }
    e.preventDefault();
    if (!e.cancelable) putBack = { el: e.target, v: e.target.value };
    if (no) return;
    if (e.cancelable && keys[0].key !== 'Unidentified') return keys.forEach(later);
    deafen(false, true); sayMore(NOT_TAKEN);
  }, true);
  document.addEventListener('input', e => { if (!putBack || e.target !== putBack.el) return; e.target.value = putBack.v; putBack = null; e.stopImmediatePropagation(); }, true);

  /* ---------- moving ---------- */
  function sel(r, c, ext) {
    const s = pos(); r = Math.max(0, Math.min(lastRow(), r)); c = Math.max(0, Math.min(lastCol(), c));
    if (ext) XL.select(s.r, s.c, r, c, sight(came())); else XL.select(r, c, r, c, sight(came()));
  }
  const from = ext => { const s = pos(); return ext ? [s.r2, s.c2] : [s.r, s.c]; };
  const move = (dr, dc, ext) => { const [r, c] = from(ext); sel(r + dr, c + dc, ext); };
  function jump(dr, dc, ext) {
    let [r, c] = from(ext);
    const R = lastRow(), C = lastCol(), inb = (a, b) => a >= 0 && b >= 0 && a <= R && b <= C, has = (a, b) => inb(a, b) && holds(at(a, b));
    if (!inb(r + dr, c + dc)) return;
    if (has(r, c) && has(r + dr, c + dc)) while (has(r + dr, c + dc)) { r += dr; c += dc; }
    else { do { r += dr; c += dc; } while (inb(r + dr, c + dc) && !has(r, c)); }
    sel(r, c, ext);
  }
  function end(ext) { let R = 0, C = 0; XL.sheet().rows.forEach((row, r) => row.cells.forEach((x, c) => { if (holds(at(r, c))) { R = Math.max(R, r); C = Math.max(C, c); } })); sel(R, C, ext); }
  function all() { go2(0, 0, lastRow(), lastCol()); }
  function rows() { const g = rng(); go2(g.r1, 0, g.r2, lastCol()); }
  function cols() { const g = rng(); go2(0, g.c1, lastRow(), g.c2); }

  /* ---------- the clipboard ---------- */
  /* a sum goes out as a plain number, so Excel can add it up */
  const given = cell => { const t = txt(cell.t); return /^-?\s*₪/.test(t) ? t.replace(/[₪,\s]/g, '') : t; };
  const q = s => /[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  /* Plain text has no kinds of cells, and Excel would run a name that looks like a formula. A phone and a sum stay as they are. */
  const FORMULA = /^(?:[=@]|[+-](?![\d\s.,₪-]*$))/, tame = s => FORMULA.test(s) ? "'" + s : s, untame = s => s[0] === "'" && FORMULA.test(s.slice(1)) ? s.slice(1) : s;
  function parseTSV(t) {
    const out = []; let row = [], s = '', inQ = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (inQ) { if (ch === '"') { if (t[i + 1] === '"') { s += '"'; i++; } else inQ = false; } else s += ch; }
      else if (ch === '"' && s === '') inQ = true;
      else if (ch === '\t') { row.push(s); s = ''; }
      else if (ch === '\n') { row.push(s); out.push(row); row = []; s = ''; }
      else if (ch !== '\r') s += ch;
    }
    if (s !== '' || row.length) { row.push(s); out.push(row); }
    return out.map(r => r.map(untame));
  }
  const hex = c => /^#?[0-9a-f]{6}$/i.test(c || '') ? '#' + c.replace('#', '') : '';
  function block(g) {
    const data = []; let html = '<table dir="rtl" style="border-collapse:collapse">';
    for (let r = g.r1; r <= g.r2; r++) {
      const row = []; html += '<tr>';
      for (let c = g.c1; c <= g.c2; c++) {
        const cell = at(r, c), v = given(cell); row.push(v);
        /* a phone keeps its first zero only as text */
        const st = (/^[\d.]+$/.test(v) && txt(cell.t) !== v ? '' : "mso-number-format:'\\@';") + (hex(cell.fill) ? `background:${hex(cell.fill)};` : '') + (hex(cell.ink) ? `color:${hex(cell.ink)};` : '') + (cell.bold ? 'font-weight:700;' : '')
          + (cell.italic ? 'font-style:italic;' : '') + (cell.underline ? 'text-decoration:underline;' : '') + (/^(right|left)$/.test(cell.align) ? `text-align:${cell.align};` : '') + (+cell.size ? `font-size:${+cell.size}pt;` : '');
        html += `<td${st ? ` style="${st}"` : ''}>${esc(v)}</td>`;
      }
      data.push(row); html += '</tr>';
    }
    return { data, tsv: data.map(row => row.map(v => q(tame(v))).join('\t')).join('\n'), html: html + '</table>' };
  }
  /* Marks the selected cells and gives what goes to the clipboard, or null when they cannot be cut.
     A cut changes nothing until it is pasted, as in Excel. */
  function take(cut) {
    const g = rng(), ids = {};
    if (cut) for (const { cell, r, c } of picked()) {
      if (!holds(cell)) continue;
      if (!clears(cell, c)) { XL.select(r, c, r, c, { scroll: true }); say(NO_CUT); return null; }
      ids[cell.id] = [r, c];
    }
    const b = block(g);
    uncopied = false; clip = { ...g, f: U.xl.f, m: U.xl.m, cut: cut ? ids : null, ...b }; taken = b.data; cutOut = cut ? { f: U.xl.f, m: U.xl.m, tsv: b.tsv } : null; march(); state();
    return b;
  }
  async function toClipboard(b) {
    try {
      if (window.ClipboardItem && navigator.clipboard.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([b.tsv], { type: 'text/plain' }), 'text/html': new Blob([b.html], { type: 'text/html' }) })]);
      else await navigator.clipboard.writeText(b.tsv);
      return true;
    } catch { return false; }
  }
  async function copy(cut) { const b = take(cut); if (b && !await toClipboard(b)) say(noCopy()); }
  function forget() { clip = null; march(); state(); }
  /* another person: also the open cell and what was not saved are not theirs */
  function forgetPerson() { open = clip = taken = cutOut = last = painter = stray = deaf = null; uncopied = false; lost = []; line = []; ed.style.display = 'none'; ed.value = ''; }
  function march() {
    const a = $('xants'); if (!a) return;
    a.hidden = !(clip && clip.f === U.xl.f && clip.m === U.xl.m);
    if (!a.hidden) XL.place(a, clip.r1, clip.c1, clip.r2, clip.c2);
  }

  const amount = t => { const s = txt(t).replace(/[₪,\s]/g, ''); return s === '' ? 0 : /^-?\d*\.?\d+$/.test(s) ? Number(s) : null; };
  const date = t => { const m = txt(t).trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](?:20)?(\d{2})$/); return m && m.slice(1).map(Number).join('.'); };
  /* the cell holds the value already, so a part of the table that went to Excel and back is taken with its dates and totals */
  function same(cell, v) {
    const t = oneLine(v);
    if ([cell.t, cell.raw ?? cell.t, given(cell)].some(x => oneLine(x) === t)) return true;
    if (cell.num || cell.k === 'sum') return amount(t) != null && amount(t) === amount(given(cell));
    return !!date(t) && date(t) === date(cell.t);
  }
  /* why it does not fit, from the cell that was chosen */
  function noRoom(H, W, g) {
    const R = XL.sheet().rows.length, C = XL.sheet().columns.length;
    if (g.r1 >= R || g.c1 >= C) return OUTSIDE;
    const out = [g.r1 + H > R && `${many(H, 'שורה אחת', 'שורות')}, ומהתא שנבחר ${R - g.r1 === 1 ? 'נשארה רק שורה אחת' : `נשארו רק ${R - g.r1} שורות`} עד סוף הטבלה`,
      g.c1 + W > C && `${many(W, 'עמודה אחת', 'עמודות')}, ומהתא שנבחר ${C - g.c1 === 1 ? 'נשארה רק עמודה אחת' : `נשארו רק ${C - g.c1} עמודות`} עד סוף הטבלה`].filter(Boolean);
    return out.length ? `הועתקו ${out[0]}. שום תא לא השתנה.`.replace('הועתקו שורה', 'הועתקה שורה').replace('הועתקו עמודה', 'הועתקה עמודה') : 'חלק מהתאים שנבחרו הוא מחוץ לטבלה, ולכן שום תא לא השתנה. בחר רק תאים שבתוך הטבלה.';
  }
  /* What it would write, or null when one place cannot take its value: it is selected, and the person is told. M is repeated until the area is full. */
  function plan(M, g) {
    const W = Math.max(...M.map(r => r.length)), out = [];
    for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) {
      const v = M[(r - g.r1) % M.length][(c - g.c1) % W], cell = at(r, c);
      if (v === undefined) continue;
      if (same(cell, v)) continue;
      if (c >= XL.sheet().columns.length || r >= XL.sheet().rows.length) { say(noRoom(M.length, W, g)); return null; }
      if (!canType(cell, c)) { XL.select(r, c, r, c, { scroll: true }); say(NOT_TYPED); return null; }
      out.push({ cell, r, c, v });
    }
    return out;
  }
  const sameText = (a, b) => a.replace(/\r/g, '').trimEnd() === b.trimEnd();
  async function paste(text) {
    if (busy) return;
    if (LOCK.on()) return LOCK.ask();
    if (uncopied) { uncopied = false; return say(OLD_COPY); }
    const mine = clip && clip.f === U.xl.f && clip.m === U.xl.m && (text == null || sameText(text, clip.tsv));
    if (cutOut && !(mine && clip.cut) && (text == null || sameText(text, cutOut.tsv))) return say(cutOut.f === U.xl.f && cutOut.m === U.xl.m ? CUT_GONE : CUT_ELSEWHERE);
    const M = mine || text == null ? clip?.data ?? [] : parseTSV(text.replace(/\r?\n$/, ''));
    if (!M.length) return;
    const g = rng(), H = M.length, W = Math.max(...M.map(r => r.length)), cut = mine ? clip.cut : null;
    const tiled = !cut && (g.r2 - g.r1 + 1) % H === 0 && (g.c2 - g.c1 + 1) % W === 0;
    const area = tiled ? g : { r1: g.r1, c1: g.c1, r2: g.r1 + H - 1, c2: g.c1 + W - 1 };
    const ps = plan(M, area); if (!ps) return;
    const empty = [];
    for (const id in cut) { const [r, c] = cut[id]; if (r < area.r1 || r > area.r2 || c < area.c1 || c > area.c2) empty.push({ cell: at(r, c), r, c, v: '' }); }
    const w = where(), h = hands, there = back(area), ok = await writeMany([...empty, ...ps]);
    if (ok) { if (cut) { cutOut = null; forget(); } if (still(w) && h === hands) there(); }
    drain(ok);
  }
  const active = () => route() === 'tables' && xs() && document.activeElement === xs() && !open && $('modal').hidden;
  function onCopy(e, cut) {
    if (!active() || busy) return;
    e.preventDefault(); copied = Date.now(); clearTimeout(late);
    const b = take(cut); if (!b) return;
    e.clipboardData.setData('text/plain', b.tsv); e.clipboardData.setData('text/html', b.html);
  }
  document.addEventListener('copy', e => onCopy(e, false));
  document.addEventListener('cut', e => onCopy(e, true));
  document.addEventListener('paste', e => {
    if (uncopied && open && !open.done && !pasting && e.target.matches?.('#xed,#xfx')) { e.preventDefault(); uncopied = false; return say(OLD_COPY); }
    if (pasting) { e.preventDefault(); pasting.got = e.clipboardData.getData('text/plain'); pasting = null; return; }
    if (active()) { e.preventDefault(); clearTimeout(late); paste(e.clipboardData.getData('text/plain')); }
  });
  document.addEventListener('keyup', () => { pasting = null; });

  /* ---------- fill ---------- */
  const box4 = g => 'r1' in g ? g : { r1: Math.min(g.r, g.r2), r2: Math.max(g.r, g.r2), c1: Math.min(g.c, g.c2), c2: Math.max(g.c, g.c2) };
  /* the cells of `from` go on into the rest of `to`, which holds them */
  async function fill(a, b) {
    if (waiting()) return say(NOT_DONE);
    if (LOCK.on()) return LOCK.ask();
    const f = box4(a), t = box4(b), H = f.r2 - f.r1 + 1, W = f.c2 - f.c1 + 1, ps = [];
    for (let r = t.r1; r <= t.r2; r++) for (let c = t.c1; c <= t.c2; c++) {
      if (r >= f.r1 && r <= f.r2 && c >= f.c1 && c <= f.c2) continue;
      const src = at(f.r1 + ((r - f.r1) % H + H) % H, f.c1 + ((c - f.c1) % W + W) % W);
      const p = plan([[given(src)]], { r1: r, r2: r, c1: c, c2: c }); if (!p) return;
      ps.push(...p);
    }
    const w = where(), h = hands, there = back(t), ok = await writeMany(ps);
    if (ok && still(w) && h === hands) there();
    drain(ok);
  }
  /* one row takes the row over it, as in Excel, and the head of the table is never copied down */
  function down() { const g = rng(); if (g.r1 === g.r2) g.r1--; g.r1 = Math.max(1, g.r1); if (g.r1 < g.r2) fill({ ...g, r2: g.r1 }, g); }
  function side() { const g = rng(); if (g.c1 === g.c2) g.c1--; if (g.c1 >= 0) fill({ ...g, c2: g.c1 }, g); }

  /* ---------- clearing, colors, payment ---------- */
  function clear() {
    if (LOCK.on()) return LOCK.ask();
    const g = rng();
    /* as in Excel: one cell is empty at once, and Ctrl+Z brings it back */
    if (g.r1 === g.r2 && g.c1 === g.c2) {
      const s = pos(), cell = cur(); focusGrid();
      if (!holds(cell)) return;
      if (!canType(cell, s.c)) return say(NOT_HERE);
      if (!clears(cell, s.c) && cell.k !== 'sent') return say(NEVER_EMPTY);
      return writeMany([{ cell, r: s.r, c: s.c, v: '' }]).then(drain);
    }
    const all = picked(), ps = all.filter(p => clears(p.cell, p.c)).map(p => ({ ...p, v: '' })), n = ps.length;
    if (!n) { if (all.some(p => holds(p.cell))) say(NO_CLEAR); return; }
    ask(n === 1 ? 'למחוק את מה שכתוב בתא אחד?' : `למחוק את מה שכתוב ב-${n} תאים?`, undoes() + ' תאים שאי אפשר לרוקן נשארים כמו שהם.', [
      ['מחק', '', async () => { focusGrid(); drain(await writeMany(ps)); }], ['ביטול', '', focusGrid]]);
  }
  const bare = c => c ? c.replace('#', '').toUpperCase() : null;
  /* every cell but a title and a total: a color goes over the date of a row too */
  const looks = () => picked().map(p => p.cell).filter(x => x.id && !x.id.startsWith('fixed|'));
  async function color(patch) {
    if (busy) return;
    const ids = looks().map(x => x.id);
    if (!ids.length) return say('fill' in patch || 'ink' in patch ? NO_COLOR : NO_LOOK);
    const r = await send('markCells', { ...where(), ids, ...patch });
    if (r.ok) last = { patch };
    drain(r.ok);
  }
  /* the colors that were chosen by hand go, and those of the marks are seen again */
  const plain = () => color({ fill: null, ink: null });
  /* as in Excel: it goes on for all of them, and off only when all of them have it */
  const toggleLook = k => color({ [k]: !looks().every(x => x[k]) });
  /* the look of a cell as the brush takes it. A plain cell gives the automatic look. */
  const lookOf = x => ({ fill: bare(x.fill), ink: bare(x.ink), size: x.size ?? null, bold: x.bold ? true : x.dyed ? false : null, italic: x.italic || null, underline: x.underline || null, align: x.align ?? null });
  async function restore() {
    const ids = picked().filter(p => p.cell.id && p.cell.man).map(p => p.cell.id); if (!ids.length) return;
    const r = await send('restoreCells', { ...where(), ids });
    if (r.ok && !r.message) say('חזר לערך האוטומטי');
    drain(r.ok);
  }
  const paidText = (paid, owed, owes) => paid ? (owed ? 'סומן כשולם. ירד מ«גבייה» ונכנס ל«תזרים»' : 'סומן כשולם, ונכנס ל«תזרים»') : owes ? 'חזר ל«גבייה», וירד מ«תזרים»' : 'סומן «לא שולם», וירד מ«תזרים»';
  /* the button of a message that takes back what it says */
  const takeBack = token => token && { label: 'בטל', run: () => { sent = null; const back = async () => drain((await send('undo', { token })).ok); if (waiting()) line.push({ any: true, run: back }); else back(); } };
  async function pay(args) {
    const id = cur().stop; if (!id || busy) return;
    const x = byId(id); if (x && Object.keys(args).every(k => x[k] === args[k])) return;
    /* a debt is written only when the day is closed */
    const inDebts = () => S.debts.some(d => d.stop === id), owed = inDebts();
    const r = await send('payment', { stop: id, ...args });
    if (r.ok && !r.message && 'paid' in args) say(paidText(args.paid, owed, inDebts()), takeBack(r.undo));
    if (!r.ok) XL.paintSel(); // the box in the strip goes back to what is true
    drain(r.ok);
  }
  /* ---------- the marks of the legend ---------- */
  /* A mark changes the thing itself, and the color follows from it here, in the app and in the files. What each cell can be marked as:
     a certificate by its type, and a row of a customer by the payment and the invoice. */
  const NO_MARK = { kind: 'את סוג התעודה מסמנים בתא שיש בו מספר תעודה, ב«פירוט».', unpaid: '«לא שולם» מסמנים בשורה של לקוח פרטי, ב«לקוחות».', asked: '«ביקש חשבונית» מסמנים בשורה של לקוח או של חברה, ב«לקוחות».' };
  const askedOf = key => byId(key)?.req ?? (p => p ? !!at(p.r, p.c).asked : false)(find('invoice|' + key));
  const isMarked = (mark, key) => KIND[mark] ? byId(key)?.kind === mark : mark === 'asked' ? askedOf(key) : !byId(key)?.paid;
  /* [{key, t}] of the cells that are chosen: a delivery, or a company in the invoices of its month */
  function marked(mark) {
    const out = new Map(), rows = XL.sheet().rows;
    for (const { cell, r } of picked()) {
      if (KIND[mark]) { for (const p of cell.papers ?? []) out.set(p.stop, p.t || 'בלי מספר'); continue; }
      const key = cell.id && rows[r]?.cells.find(x => x.k === 'invoice')?.id.slice(8), x = key && byId(key);
      if (key && (mark === 'asked' || x?.priv > 0)) out.set(key, x ? who(x) : '');
    }
    return [...out].map(([key, t]) => ({ key, t }));
  }
  /* Numbers that were written by hand on a day without a delivery: there is nothing here that has a type, so they get only its color. */
  const written = mark => KIND[mark] && U.xl.f === 'det' ? picked().filter(({ cell }) => cell.k === 'papers' && cell.t && !cell.papers?.length) : [];
  const inkOf = mark => (S.inks[mark] ?? '').toUpperCase();
  const canMark = mark => XL.MARKS[U.xl.f].includes(mark) && marked(mark).length + written(mark).length > 0;
  const allMarked = mark => { const a = marked(mark), b = written(mark); return a.length + b.length > 0 && a.every(x => isMarked(mark, x.key)) && b.every(({ cell }) => (bare(cell.ink) || S.inks.delivery) === inkOf(mark)); };
  /* what each certificate shows now, so what another device changed while a menu or a question is open is not written over */
  const seenOf = keys => Object.fromEntries(keys.map(byId).filter(Boolean).map(x => [x.id, { kind: x.kind, name: x.name, addr: x.addr, phone: x.phone }]));
  /* A second press on the same mark while the first was on its way, or right after it as in a double click, is one press: it
     would take off what the first one put. */
  let sent = null;
  const twice = (mark, keys) => !!sent && sent.is === mark + keys && came() < Math.max(sent.till, sent.from + 500);
  /* spot: where a menu opens. keys: it was asked for from the keyboard. */
  function putMark(mark, spot, keys) {
    if (busy) return;
    const on = XL.MARKS[U.xl.f].includes(mark) ? marked(mark) : [];
    if (!on.length && written(mark).length) return color({ ink: inkOf(mark) });
    if (!on.length) return say(NO_MARK[KIND[mark] ? 'kind' : mark]);
    const s = rng(), many = on.length > 1, all = on.map(x => x.key), was = seenOf(all);
    if (twice(mark, all)) return;
    if (!many) return setMark(mark, all, spot, keys, was);
    /* one cell with several certificates: which of them */
    if (KIND[mark] && s.r1 === s.r2 && s.c1 === s.c2) return pop(`<div class="ph2">מה לסמן «${MARK[mark]}»?</div>` + mi('markof', '', on.length === 2 ? 'שתי התעודות' : `כל ${on.length} התעודות`, '', esc(JSON.stringify([mark, all, was])))
      + '<hr>' + on.map(x => mi('markof', isMarked(mark, x.key) ? 'check' : '', `<b class="${MARK_CLASS[byId(x.key)?.kind ?? 'delivery']}">${esc(x.t)}</b>`, '', esc(JSON.stringify([mark, [x.key], was])))).join(''), spot, keys);
    const off = !KIND[mark] && all.every(k => isMarked(mark, k)), rooms = KIND[mark] && mark !== 'transfer' ? all.filter(k => byId(k)?.kind === 'transfer').length : 0;
    const more = [rooms && `${rooms === 1 ? 'אחת מהן היא עכשיו' : `${rooms} מהן הן עכשיו`} «${KIND.transfer}», והשם והכתובת יישארו של התצוגה.`, written(mark).length && 'מספרים שנכתבו ביד ביום בלי אספקה לא ישתנו. אפשר לסמן אותם לבד.'].filter(Boolean);
    ask(`${off ? 'להוריד את הסימון' : 'לסמן'} «${MARK[mark]}» ${off ? 'מ' : 'ב'}-${on.length} ${KIND[mark] ? 'תעודות' : 'שורות'}?`, [...more, undoes()].join(' '), [
      [off ? 'הורד' : 'סמן', '', () => { focusGrid(); setMark(mark, all, spot, true, was); }], ['ביטול', '', focusGrid]]);
  }
  function setMark(mark, keys, spot, byKeys, was) {
    const on = !keys.every(k => isMarked(mark, k));
    /* a certificate always has a type, so a type is changed by choosing another */
    if (KIND[mark] && !on) return say(keys.length > 1 ? `התעודות כבר מסומנות «${KIND[mark]}».` : `התעודה כבר מסומנת «${KIND[mark]}».`);
    const go = (v, icon, label) => mi('markdo', icon, label, '', esc(JSON.stringify(v)));
    if (mark === 'transfer') return pop('<div class="ph2">לאיזו תצוגה ההעברה?</div>' + KEYS.map(k => go({ mark, keys, on, room: k, was }, '', CO[k])).join(''), spot, byKeys);
    /* whether it was paid is never guessed: the way is asked, unless «לא שולם» was only written here over a payment */
    if (mark === 'unpaid' && !on && !keys.every(k => byId(k)?.wasPaid)) return pop('<div class="ph2">איך שולם?</div>' + METHODS.filter(m => m !== 'אחר').map(m => go({ mark, keys, on, method: m }, keys.every(k => byId(k)?.method === m) ? 'check' : '', m)).join(''), spot, byKeys);
    return sendMark({ mark, keys, on, ...KIND[mark] ? { was } : {} });
  }
  async function sendMark(args) {
    if (busy) return;
    const { mark, keys, on } = args, one = keys.length === 1, inDebts = () => S.debts.some(d => keys.includes(d.stop)), owed = inDebts();
    const left = mark === 'transfer' && keys.some(k => byId(k)?.kind !== mark), mine = sent = { is: mark + keys, from: came(), till: Infinity };
    const r = await send('mark', { ...where(), ...args }).finally(() => { mine.till = performance.now(); });
    if (r.ok) last = { mark }; else if (sent === mine) sent = null;
    if (r.ok && (!r.message || r.read)) say(KIND[mark] ? (one ? `סומנה «${KIND[mark]}»` : `${keys.length} תעודות סומנו «${KIND[mark]}»`) + (left ? `. במקום ${one ? 'הלקוח' : 'הלקוחות'} נרשמה התצוגה של ${CO[args.room]}` : '')
      : mark === 'asked' ? (on ? 'סומן «ביקש חשבונית»' : 'הסימון «ביקש חשבונית» ירד') : paidText(!on, owed, inDebts()), takeBack(r.undo));
    if (!r.ok) XL.paintSel();
    drain(r.ok);
  }
  /* the type of one certificate, from its button above the table */
  const kindMenu = (key, el) => pop('<div class="ph2">סוג התעודה</div>' + Object.keys(KIND).map(k => mi('markof', isMarked(k, key) ? 'check' : '', markH(k), '', esc(JSON.stringify([k, [key], seenOf([key])])))).join(''), el);
  async function step(name, args = {}) {
    if (busy) return;
    const s = XL.sheet();
    if (!(name === 'sheetRedo' ? s.canRedo : s.canUndo)) return;
    sent = null; // the mark may be put again right after it
    const r = await send(name, args);
    if (r.ok && !r.message) unsay();
    if (r.ok && r.month && r.month !== U.xl.m) XL.open(U.xl.f, { m: r.month });
    drain(r.ok);
  }
  async function toggle() { const s = pos(), cell = cur(); drain(await writeMany([{ cell, r: s.r, c: s.c, v: holds(cell) ? '' : '✓' }])); }
  async function again() {
    if (!last || busy) return;
    if (last.patch) return color(last.patch);
    if (last.mark) return putMark(last.mark, ...spotOf());
    const g = rng(), ps = plan([[last.v]], g); if (ps) drain(await writeMany(ps));
  }

  /* ---------- menus ---------- */
  function pop(html, spot, keys) {
    menu(html, spot);
    const p = $('pop'), bs = () => [...p.querySelectorAll('button')];
    p.onmousedown = e => e.preventDefault();
    p.onclick = e => { const b = e.target.closest('[data-e]'); if (b) { closeMenu(); ribbon(b.dataset.e, b); } };
    p.onkeydown = e => {
      const i = bs().indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: 1, ArrowRight: -1 }[e.key];
      if (d) { e.preventDefault(); bs()[(i + d + bs().length) % bs().length].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); focusGrid(); }
      else if (e.key === 'Tab') { e.preventDefault(); closeMenu(); focusGrid(); }
    };
    if (keys) bs()[0]?.focus();
  }
  const mi = (x, icon, label, key = '', v = '') => `<button type="button" class="mi" data-e="${x}" data-v="${v}">${icon ? ic(icon, 16) : ''}${label}${key ? `<small>${key}</small>` : ''}</button>`;
  const sw = (x, c, name) => `<button type="button" data-e="${x}" data-v="${c}" style="background:${hex(c)}"${name ? ` title="${name}"` : ''} aria-label="${name || c}"></button>`;
  function colorMenu(bg, el) {
    const x = bg ? 'setbg' : 'setfc';
    pop(`<div class="ph2">${bg ? 'צבע מילוי' : 'צבע גופן'}</div><div class="sws">${(bg ? FILLS : INKS).map(c => sw(x, c)).join('')}</div><hr>` + mi(x, '', bg ? 'ללא מילוי' : 'צבע אוטומטי'), el);
  }
  function cellMenu(x, y, keys) {
    const cell = cur(), d = cell.stop && byId(cell.stop), ps = picked(), can = XL.MARKS[U.xl.f].filter(canMark);
    const small = PHONE.matches, more = (v, icon, t) => mi('sheetdo', icon, t, '', v);
    pop((small && (d || cell.t) ? `<div class="ph2">${esc(d ? who(d) : cell.t)}${d ? ' · ' + dd(d.day) : ''}</div>` : '') + mi('cut', 'cut', 'גזור', 'Ctrl+X') + mi('copy', 'copy', 'העתק', 'Ctrl+C') + (clip ? mi('paste', 'paste', 'הדבק', 'Ctrl+V') : '') + mi('clear', 'x', 'נקה תוכן', 'Delete')
      + (can.length ? '<hr><div class="ph2">סימון</div>' + can.map(k => mi('mark', allMarked(k) ? 'check' : '', markH(k), 'Alt+' + (Object.keys(MARK).indexOf(k) + 1), k)).join('') : '')
      + '<hr><div class="ph2">צבע אחר</div><div class="sws">' + QUICK.filter(([, c]) => c !== ASKED).map(([n, c]) => sw('quick', c, n)).join('') + FILLS.slice(0, 6).filter(c => bare(c) !== ASKED && !QUICK.some(([, q]) => q === bare(c))).map(c => sw('setbg', c)).join('') + '</div>'
      + (ps.some(p => p.cell.dyed) ? mi('autofmt', '', 'חזרה לצבע האוטומטי') : '')
      + (ps.some(p => p.cell.man) ? mi('auto', 'undo', 'חזרה לערך האוטומטי') : '')
      + (d ? '<hr>' + (d.paid ? '' : mi('paid', 'wallet', 'סמן «שולם»', '', '1')) + mi('openstop', 'route', 'פתח את האספקה') : '')
      + (small ? '<hr><div class="ph2">הגיליון</div>' + more('reach', 'table', 'בחירה של כמה תאים') + more('find', 'search', 'חיפוש בגיליון') + more('today', 'cal', 'לשורה של היום') + more('copyall', 'copy', 'העתק את הגיליון') + more('download', 'down', 'הורד כאקסל') : ''), { x, y }, keys);
  }
  /* next to the cell, for what was asked from the keyboard */
  const spotOf = () => { const s = pos(), b = XL.td(s.r, s.c).getBoundingClientRect(); return [{ x: b.right, y: b.bottom }, true]; };
  function menuKey() {
    const [b] = spotOf(); ownMenu = Date.now();
    cellMenu(b.x, b.y, true);
  }
  /* the browser sends its own menu after the menu key, and the sheet already opened one */
  document.addEventListener('contextmenu', e => { if (Date.now() - ownMenu < 1000) { e.preventDefault(); e.stopPropagation(); } }, true);

  const CMD = {
    undo: () => step('sheetUndo'), redo: () => step('sheetRedo'),
    cut: () => copy(true), copy: () => copy(false), paste: () => paste(null),
    painter: () => { painter = painter ? null : lookOf(cur()); state(); },
    b: () => toggleLook('bold'), i: () => toggleLook('italic'), u: () => toggleLook('underline'),
    size: v => color({ size: +v === 11 ? null : +v }),
    alR: () => color({ align: 'right' }), alC: () => color({ align: null }), alL: () => color({ align: 'left' }),
    fill: () => color({ fill: bare(lastFill) }), ink: () => color({ ink: bare(lastInk) }),
    fillmenu: (v, el) => colorMenu(true, el), inkmenu: (v, el) => colorMenu(false, el),
    setbg: v => { if (v) lastFill = v; bars(); return color({ fill: bare(v) }); },
    setfc: v => { if (v) lastInk = v; bars(); return color({ ink: bare(v) }); },
    quick: v => v ? color({ fill: bare(v) }) : plain(),
    /* a button of a menu is not there any more when its turn comes, so the next menu opens next to the cell */
    mark: (v, el) => putMark(v, ...(el?.isConnected ? [el] : spotOf())), markof: v => { const [mark, keys, was] = JSON.parse(v); if (!twice(mark, keys)) setMark(mark, keys, ...spotOf(), was); }, markdo: v => sendMark(JSON.parse(v)), kindmenu: kindMenu,
    cellmenu: () => { const [b] = spotOf(); cellMenu(b.x, b.y); }, methodof: methodOf,
    /* what has a button of its own on a computer */
    sheetdo: v => {
      if (v === 'reach') return XL.reach();
      if (v === 'find') { $('xlp').classList.add('finding'); return XL.find(); }
      $('xlp').querySelector(`.xfiles [data-x=${v}]`)?.click();
    },
    clear, auto: restore, autofmt: () => color(lookOf({})),
    paid: v => pay({ paid: v === '1' }), req: (v, el) => pay({ req: el.checked }), method: v => pay({ method: v }),
    keys: keysMenu, copyall: copyAll, resend, giveup: () => { lost = []; stray = null; XL.paintSel(); },
    openstop: () => { const id = cur().stop; if (id) openStop(id); },
  };
  /* the list of shortcuts: the same keys as Excel, so nothing has to be learned again */
  function keysMenu() {
    const K = [
      ['ניווט', [['חץ', 'תא אחד לכל כיוון'], ['Tab | Shift+Tab', 'התא הבא או הקודם'], ['Enter | Shift+Enter', 'למטה או למעלה'], ['Ctrl+חץ', 'לקצה הנתונים'], ['Ctrl+Home | Ctrl+End', 'תחילה או סוף'], ['PageDown | PageUp', 'מסך למטה או למעלה']]],
      ['בחירה', [['Shift+חץ', 'הרחבת הבחירה'], ['גרירה בעכבר', 'בחירת טווח'], ['Ctrl+A', 'כל הגיליון'], ['Ctrl+Space', 'עמודה שלמה'], ['Shift+Space', 'שורה שלמה']]],
      ['עריכה', [['הקלדה', 'מחליפה את מה שבתא'], ['F2', 'עריכה בתוך התא'], ['לחיצה כפולה', 'עריכה בתוך התא'], ['Delete', 'ניקוי התאים שנבחרו'], ['Esc', 'ביטול העריכה'], ['Space', 'סימון ✓ בעמודת «נשלח»']]],
      ['העתקה', [['Ctrl+C', 'העתקה'], ['Ctrl+X', 'גזירה'], ['Ctrl+V', 'הדבקה, גם מאקסל'], ['Ctrl+D', 'מילוי למטה'], ['Ctrl+R', 'מילוי הצידה'], ['גרירת הריבוע הקטן', 'משיכה לתאים סמוכים']]],
      ['סימונים ועיצוב', [['Ctrl+B', 'מודגש'], ['Ctrl+I', 'נטוי'], ['Ctrl+U', 'קו תחתון'], ...Object.keys(MARK).map((k, i) => ['Alt+' + (i + 1), markH(k)]), ['Alt+0', 'ללא צבע'], ['F4', 'שוב אותה פעולה, למשל אותו צבע']]],
      ['כללי', [['Ctrl+Z', 'ביטול'], ['Ctrl+Y', 'ביצוע שוב'], ['Ctrl+F', 'חיפוש בגיליון'], ['לחיצה ימנית', 'תפריט הפעולות של התא']]],
    ];
    const cap = t => /[א-ת]/.test(t) && t !== 'חץ' && !t.includes('+') ? `<span class="kw">${t}</span>`
      : `<span dir="ltr">${t.split('+').map(x => `<kbd>${x}</kbd>`).join('<i>+</i>')}</span>`;
    const m = $('modal');
    m.innerHTML = `<div class="dlg wide" role="dialog" aria-modal="true" aria-label="קיצורי מקלדת"><h2>קיצורי מקלדת</h2>
      <p>אותם מקשים כמו באקסל. מה שמועתק כאן נדבק באקסל, ולהפך.</p>
      <div class="kgrid">${K.map(([h, rows]) => `<section><h4>${h}</h4>${rows.map(([k, d]) => `<div class="kr"><span>${d}</span><span class="k">${k.split(' | ').map(cap).join('<i>או</i>')}</span></div>`).join('')}</section>`).join('')}</div>
      <div class="acts"><button type="button" class="btn" data-x="1">סגור</button></div></div>`;
    m.hidden = false;
    m.onclick = e => { if (e.target === m || e.target.closest('[data-x]')) { closeModal(); focusGrid(); } };
    m.querySelector('button').focus({ preventScroll: true });
  }
  /* the file as it is, without the empty grid around it */
  async function copyAll() {
    if (LOCK.on()) return LOCK.ask(copyAll);
    const s = XL.sheet(), b = block({ r1: 0, c1: 0, r2: s.rows.length - 1, c2: s.columns.length - 1 });
    say(await toClipboard(b) ? 'הגיליון הועתק. אפשר להדביק אותו באקסל.' : PHONE.matches ? 'הדפדפן לא הרשה להעתיק.' : 'הדפדפן לא הרשה להעתיק. אפשר לבחור הכול ב-Ctrl+A ולהעתיק ב-Ctrl+C.');
  }
  const bars = () => { if ($('xfillbar')) $('xfillbar').style.background = lastFill; if ($('xinkbar')) $('xinkbar').style.background = lastInk; };
  /* a button of the bar, of the strip or of a menu. Answers whether the command is known here. */
  async function ribbon(name, el) {
    if (!Object.hasOwn(CMD, name)) return false;
    /* the button is drawn again until its turn comes */
    const v = el?.dataset?.v, was = { checked: el?.checked };
    if (!/menu$/.test(name)) closeMenu();
    if (waiting() && !/menu$|^keys$|^copyall$|^giveup$/.test(name)) { wait(() => command(name, v, was), name); return true; }
    if (!await stop()) return true;
    await command(name, v, el);
    return true;
  }
  function command(name, v, el) {
    const done = CMD[name](v, el);
    if (!/menu$|^openstop$|^clear$|^sheetdo$/.test(name) && $('pop').hidden) focusGrid();
    return done;
  }
  /* what only this file knows, shown on the buttons and the status line that sheet.js drew */
  function state() {
    const rib = $('xrib'), b = x => rib?.querySelector(`[data-x="${x}"]`);
    if (b('paste')) b('paste').disabled = !clip;
    b('painter')?.setAttribute('aria-pressed', !!painter);
    /* before the finger is on the line: an iPhone looks at once whether it can be written in, and which keyboard it needs */
    if (PHONE.matches && XL.sheet() && document.activeElement !== $('xfx')) { const c = pos().c; $('xfx').readOnly = LOCK.on() || !canType(cur(), c); $('xfx').inputMode = padOf(cur(), c); }
    if (!$('xfs')) return;
    const x = cur(), on = { b: !!x.bold, i: !!x.italic, u: !!x.underline, alR: x.align === 'right', alC: !x.align || x.align === 'center', alL: x.align === 'left' };
    for (const k in on) b(k).setAttribute('aria-pressed', on[k]);
    $('xfs').value = x.size || 11;
    for (const m of rib.querySelectorAll('[data-x=mark]')) { m.classList.toggle('off', !canMark(m.dataset.v)); m.setAttribute('aria-pressed', allMarked(m.dataset.v)); }
  }
  function picked1() { if (!painter) return; if (waiting()) return say(NOT_DONE); const p = painter; painter = null; state(); color(p); }

  /* ---------- keys on the table ---------- */
  function key(e) {
    const k = e.key, sh = e.shiftKey, gr = altGr(e), mod = (e.ctrlKey || e.metaKey) && !gr, ar = ARROW[k], code = e.code;
    if (/^(Control|Shift|Alt|AltGraph|Meta|CapsLock)$/.test(k)) return;
    if (e.repeat && LOOK_KEY(e)) return e.preventDefault(); // a key that is held down is one press
    /* the keyboard came back to the table from another part of the page, and a refused cell is still open: it is still the one that waits */
    if (open?.refused && !open.done && onSheet()) { if (open.how === 'bar') open.how = 'in'; if (!deaf) { deafen(); XL.paintStatus(); } ed.focus({ preventScroll: true }); return edKey(e); }
    if (!e.again && unheard(e)) return;
    if (waiting()) return later(e);
    if (e.altKey && !mod && !gr && DIGIT.test(code)) { e.preventDefault(); const i = +code.slice(-1); if (i) putMark(Object.keys(MARK)[i - 1], ...spotOf()); else plain(); return; }
    if (mod) {
      /* The browser answers these with its own events, further up. Where it sends none for a table, what is in the sheet still works. */
      if (!sh && (code === 'KeyC' || code === 'KeyX')) { if (e.again) return copy(code === 'KeyX'); const t = Date.now(); clearTimeout(late); late = setTimeout(() => { if (copied < t && active()) copy(code === 'KeyX'); }, 150); return; }
      if (!sh && code === 'KeyV') { clearTimeout(late); late = setTimeout(() => { if (active()) paste(null); }, 150); return; }
      const map = { KeyZ: () => step(sh ? 'sheetRedo' : 'sheetUndo'), KeyY: () => step('sheetRedo'), KeyA: all, KeyD: down, KeyR: sh ? null : side,
        KeyB: () => { if (!sh) toggleLook('bold'); }, KeyI: sh ? null : () => toggleLook('italic'), KeyU: () => { if (!sh) toggleLook('underline'); } };
      if (map[code]) { e.preventDefault(); map[code](); }
      else if (ar) { e.preventDefault(); jump(...ar, sh); }
      else if (k === 'Home') { e.preventDefault(); sel(1, 0, sh); }
      else if (k === 'End') { e.preventDefault(); end(sh); }
      else if (code === 'Space') { e.preventDefault(); cols(); }
      return;
    }
    if (ar && !e.altKey) { e.preventDefault(); move(...ar, sh); return; }
    switch (k) {
      case 'Tab': e.preventDefault(); move(0, sh ? -1 : 1); return;
      case 'Enter': e.preventDefault(); move(sh ? -1 : 1, 0); return;
      case 'F2': e.preventDefault(); inside(); return;
      case 'F4': e.preventDefault(); again(); return;
      case 'Delete': e.preventDefault(); clear(); return;
      case 'Backspace': e.preventDefault(); start('over', ''); return; // on the active cell, as in Excel
      case 'Escape': painter = null; forget(); return;
      case 'Home': e.preventDefault(); sel(from(sh)[0], 0, sh); return;
      case 'End': e.preventDefault(); endOfRow(sh); return;
      case 'PageDown': e.preventDefault(); move(15, 0, sh); return;
      case 'PageUp': e.preventDefault(); move(-15, 0, sh); return;
      case 'ContextMenu': e.preventDefault(); menuKey(); return;
      case 'F10': if (sh) { e.preventDefault(); menuKey(); } return;
      case ' ': e.preventDefault(); if (sh) rows(); else if (cur().k === 'sent') toggle(); else start('over', ' '); return;
      /* letters that are built from several keys go straight to the field */
      case 'Process': case 'Dead': start('over', ' '); return;
    }
    if (k.length === 1 && (!e.altKey || gr)) { e.preventDefault(); start('over', k); }
  }
  function endOfRow(ext) { const [r] = from(ext); let c = XL.sheet().columns.length - 1; while (c > 0 && !holds(at(r, c))) c--; sel(r, c, ext); }
  /* F2 and a double click. A mark changes at once, as in the mockup. */
  function inside() { if (cur().k === 'sent' && cur().id) toggle(); else start('in'); }
  function dbl(r, c) {
    if (waiting()) return later({ key: 'F2', code: 'F2', preventDefault() {} });
    if (open || busy) return;
    const s = pos(); if (r != null && (s.r !== r || s.c !== c)) go2(r, c);
    inside();
  }

  /* ---------- staying on the cell ---------- */
  /* sheet.js drew the table or the selection again: the field, the frame of what was copied and the buttons follow */
  let following = false;
  function painted() {
    if (following || !XL.sheet()) return;
    following = true;
    if (clip?.cut && clip.f === U.xl.f && clip.m === U.xl.m && Object.entries(clip.cut).some(([id, [r, c]]) => at(r, c).id !== id)) clip = null;
    if (open) show();
    if (onSheet()) { const b = $('xfx'); if (b.value !== ed.value) b.value = ed.value; }
    march(); bars(); state(); marks();
    settle(!byHand);
    following = false;
  }
  /* a corner on every cell whose change was not saved */
  function marks() {
    for (const e of $('xg').querySelectorAll('.lost')) { e.classList.remove('lost'); e.removeAttribute('title'); }
    if (!lost.length && !stray) return;
    const n = lost.length, was = unsaved(); check();
    for (const l of lost) if (l.args.stop || l.args.file === U.xl.f && l.args.month === U.xl.m) for (const id of idsOf(l.args)) {
      const p = l.args.stop || l.args.mark === 'unpaid' ? find(id, (cell, c) => cell.stop === id && isMethod(cell, c)) : l.args.mark === 'asked' ? find('invoice|' + id) : l.args.mark ? find(id, cell => cell.papers?.some(p => p.stop === id)) : find(id), td = p && XL.td(p.r, p.c); if (!td) continue;
      td.classList.add('lost'); td.title = LOCK.on() || l.vs[id] === undefined ? 'השינוי כאן לא נשמר' : l.vs[id] === '' ? 'המחיקה כאן לא נשמרה' : `«${l.vs[id]}» לא נשמר`;
    }
    if (n !== lost.length || was !== unsaved()) XL.paintStatus();
  }
  /* another screen, or the page is closing: a cell never stays half written */
  addEventListener('hashchange', () => { stop(); now = was = null; chosen(); own(); if (route() === 'tables') return; clip = null; painter = null; mustSee(untaken()); });
  addEventListener('pagehide', () => { stop(); });

  return { finger: () => finger, tap, waiting, wait, gone, chosen, scrolled: () => settle(!byHand), key, dbl, forget, forgetPerson, hold, menu: cellMenu, ribbon, stop, fill, painted, picked: picked1, cell: () => open && !open.done ? open.id : '', mode: () => open ? 'עריכה' : '', typed, unsaved, slow: () => slow, canResend: () => (lost.length > 0 || !!stray && !stray.unknown) && !open };
})();
