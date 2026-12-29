'use strict';
/* The three Excel files, drawn like the mover's own files: a sheet for each month, cells ready from ENGINE.sheet.
   This file draws, selects with the mouse, finds, and moves between files and months. Typing, keys, the clipboard, colors and
   the menu are in sheet-edit.js, which puts its part in XL.edit. Row 0 is the header, and rows and columns count from 0.

   What sheet-edit.js uses
     XL.sheet()                     the sheet now shown, or null while its month loads
     XL.file(), XL.month()          'cust', 202612
     XL.rows(), XL.cols()           size of the grid, with the empty cells around the file
     XL.cell(r, c)                  the cell. An empty one around the file has id null and edit false
     XL.sel()                       {r, c, r2, c2, ar, ac}: r<=r2, c<=c2, and ar, ac is the active cell
     XL.select(r, c, r2, c2, {scroll: true})   r, c becomes the active cell, r2, c2 the opposite corner. Without scroll the view stays
     XL.cells()                     the selected cells of the file, as rows of cells
     XL.td(r, c)                    the element
     XL.place(el, r, c, r2, c2)     puts a frame such as #xants around cells
     XL.paint()                     draws again after the data changed. Scroll, selection and #xed stay
     XL.paintSel(), XL.paintStatus(), XL.reveal(r, c), XL.focus(), XL.scale(), XL.zoom()
     XL.find()                      goes to the find box
     XL.QUICK                       the quick colors [name, 'RRGGBB']
   What it finds on the page: #xs (the box with the focus), #xw, #xed (textarea in the grid, hidden), #xfx (the line above),
   #xants and #xfillb (dashed frames, hidden), #xfillbar and #xinkbar (the last color, in the ribbon).
   What is called when it is there
     XL.edit.key(e)                 a key while the grid has the focus
     XL.edit.dbl(r, c)              double click
     XL.edit.menu(x, y)             right click, after the cell was selected
     XL.edit.ribbon(cmd, el)        a click on [data-x]: undo redo paste cut copy painter fill fillmenu ink inkmenu quick (el.dataset.v) b i u alR alC alL size (el.dataset.v) copyall keys auto paid (el.dataset.v) req
     XL.edit.stop()                 before another cell, sheet, month or screen. false: stay here
     XL.edit.fill(from, to)         the handle was dragged. Both {r, c, r2, c2}, and to holds from
     XL.edit.picked()               the mouse let go after choosing cells (for the brush)
     XL.edit.painted()              after every drawing of the grid or the selection: frames, buttons that are off
     XL.edit.unsaved(), XL.edit.canResend(), XL.edit.slow()   for the status bar: what was not saved, whether it can be sent again, and a save that takes long
     XL.edit.typed()                something typed in the open cell was not sent yet
     XL.edit.waiting(), XL.edit.wait(run)   a change is on its way, and what to do after it on the cells that are chosen now
     XL.edit.scrolled()             the page scrolled the grid by itself
     XL.edit.mode()                 text for the status bar while typing, or nothing
     XL.edit.finger(), XL.edit.tap(r, c)   whether the last press was of a finger on a phone, and its press on the cell that is chosen already
   On a phone the page is the same one, and mobile-tables.css places its parts. A finger that scrolls sends no mouse events, so it
   never chooses; a tap sends them, so it goes through everything that guards a press of the mouse. */

const XL = (() => {
  const FILES = {
    cash: { name: y => 'תזרים ' + y, tab: 'פנטהאוז  ' },
    det: { name: y => 'ת פירוט ' + y, tab: 'פירוט  ' },
    cust: { name: y => 'ת לקוחות ' + y, tab: 'לקוחות ' },
  };
  const ORDER = Object.keys(FILES);
  /* The marks that have a meaning in each table. A sum of «תזרים» is of several deliveries, so nothing there is marked by one. */
  const MARKS = { cash: [], det: Object.keys(KIND), cust: ['unpaid', 'asked'] };
  /* the fills of the app, by the names of their colors only: a color has no meaning of its own */
  const QUICK = [['צהוב', 'FFF2CC'], ['תכלת', 'BDD7EE'], ['ירוק', 'E2EFDA'], ['כתום', 'F8CBAD']];
  const EXTRA = 4, DEFW = 74, MINROWS = 46, HEADW = 34, HEADH = 22, NONE = { id: null, t: '', raw: '', k: 'none', edit: false, canBeEmpty: true, num: false, stop: null, day: null };

  /* X is U.xl: file, month, the active cell r, c, the opposite corner r2, c2, zoom, and widths changed by hand */
  let X, sheet = null, nC = 0, nR = 0, spare = 0, trs = [], drawn = [], shape = '', marked = null, drag = null, watch = null, bound = false,
    loads = {}, seen = {}, getting = false, hits = null, scroller = 0, second = null, reach = false, want = null; // want: the place to go to when the sheet is there

  const REACH = 'לחץ על התא האחרון, וכל מה שביניהם ייבחר.';
  const xy = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const L = c => (c > 25 ? L(Math.floor(c / 26) - 1) : '') + String.fromCharCode(65 + c % 26);
  const own = () => sheet ? sheet.columns.length : 0;
  const cell = (r, c) => sheet?.rows[r]?.cells[c] ?? NONE;
  const cur = () => cell(X.r, X.c);
  const td = (r, c) => trs[r]?.cells[c + 1];
  const rng = () => ({ r: Math.min(X.r, X.r2), c: Math.min(X.c, X.c2), r2: Math.max(X.r, X.r2), c2: Math.max(X.c, X.c2), ar: X.r, ac: X.c });
  const scale = () => { const s = $('xs'); return s.getBoundingClientRect().width / s.offsetWidth || 1; };
  const yearOf = m => Math.floor(m / 100);
  const here = () => route() === 'tables' && $('xs');
  const focus = () => { if ($('modal').hidden) $('xs')?.focus({ preventScroll: true }); };
  const stopTyping = () => XL.edit?.stop?.() !== false;

  /* ---------- sizes: characters and points of an Excel file, in pixels (Arial 11); 7.75 a character lets the seven columns of «פירוט» in at 1200 ---------- */
  const colW = c => X.w?.[X.f]?.[c] ?? (sheet.columns[c] ? Math.round((sheet.columns[c].width ?? 9) * 7.75 + 5) : DEFW);
  const zw = c => Math.round(colW(c) * X.zoom);
  const rowH = r => Math.round((sheet.rows[r]?.height ?? 20.1) * 4 / 3 * X.zoom);
  /* what is printed is only the columns of the file, on a page of A4 on its side: see print.css */
  function paperW() {
    let w = HEADW;
    for (let c = 0; c < own(); c++) w += zw(c);
    $('xw').style.setProperty('--own', w + 'px'); $('xw').style.setProperty('--fit', Math.min(1, 1040 / w).toFixed(3));
  }
  const tableW = () => { let w = HEADW + spare; for (let c = 0; c < nC; c++) w += zw(c); return w; };
  /* Excel's grid has no end. Here the empty columns go on to the edge of the window, and the last one takes what is left. */
  function measure() {
    const vw = $('xs').clientWidth;
    let w = HEADW, n = 0;
    for (; n < own(); n++) w += zw(n);
    for (let e = 0; e < 60 && (e < EXTRA || w + zw(n) <= vw); e++) w += zw(n++);
    nC = n; spare = Math.max(0, vw - w);
    nR = Math.max(MINROWS, sheet.rows.length + 13);
  }

  /* ---------- drawing ---------- */
  const color = v => /^#?[0-9a-f]{6}$/i.test(v ?? '') ? '#' + v.replace('#', '') : '';
  function tdHtml(x, r, c, framed) {
    const bg = color(x.fill), fc = color(x.ink), t = String(x.t ?? '');
    const px = n => `font-size:${(n * 4 / 3 * X.zoom).toFixed(1)}px;`;
    const st = (bg ? `background:${bg};` : '') + (fc ? `color:${fc};` : '') + (x.bold ? 'font-weight:700;' : '') + (x.italic ? 'font-style:italic;' : '') + (x.underline ? 'text-decoration:underline;' : '')
      + (/^(right|left)$/.test(x.align) ? `text-align:${x.align};` : '') + (+x.size ? px(+x.size) : '');
    /* the cell has what all its certificates have, and a certificate only what is its own */
    const run = p => {
      const own = (p.italic && !x.italic ? 'font-style:italic;' : '') + (p.underline && !x.underline ? 'text-decoration:underline;' : '') + (+p.size && p.size !== x.size ? px(+p.size) : '');
      const plain = p.kind && p.bold === false ? 'font-weight:400;' : '', ink = !p.kind && p.ink ? `color:${color(p.ink)};` : '', s = plain + ink + own, at = s ? ` style="${s}"` : '';
      return p.kind ? `<span class="k-${esc(p.kind)}"${at}>${esc(p.t)}</span>` : p.bold ? `<b${at}>${esc(p.t)}</b>` : s ? `<span${at}>${esc(p.t)}</span>` : esc(p.t);
    };
    const body = x.runs && !fc ? x.runs.map(run).join('') : t[0] === '₪' ? ltr(t) : esc(t);
    return `<td data-r="${r}" data-c="${c}" class="${framed ? 'tb' : ''}${x.man ? ' man' : ''}"${st ? ` style="${st}"` : ''}>${body}</td>`;
  }
  /* the empty rows of «לקוחות» are framed down to row 41, as in the mover's file */
  const lastFramed = () => X.f === 'cust' ? Math.max(41, sheet.rows.length + 6) : sheet.rows.length;
  function rowHtml(r) {
    const framed = r < lastFramed(), n = own(), row = sheet.rows[r];
    let h = `<th class="xr${framed ? ' tb' : ''}" data-row="${r}">${r + 1}</th>`;
    for (let c = 0; c < nC; c++) h += tdHtml(row?.cells[c] ?? NONE, r, c, framed && c < n);
    return h;
  }
  function headHtml() {
    let h = `<colgroup><col style="width:${HEADW}px">`;
    for (let c = 0; c < nC; c++) h += `<col${c < own() ? '' : ' class="sp"'} style="width:${zw(c) + (c === nC - 1 ? spare : 0)}px">`;
    h += '</colgroup><thead><tr><th class="xr xc" data-all="1"></th>';
    for (let c = 0; c < nC; c++) h += `<th class="${c < own() ? 'tb' : ''}" data-col="${c}">${L(c)}<i class="rz" data-rz="${c}"></i></th>`;
    return h + '</tr></thead><tbody></tbody>';
  }
  /* Draws what changed. The same sheet keeps its rows, so a sum that was typed does not redraw 300 customers. */
  function paint() {
    const sc = $('xs'); if (!sc) return;
    X = U.xl;
    if (!load(X.m)) return;
    sheet = ENGINE.sheet(X.f, X.m);
    const kept = follow();
    measure();
    const now = [X.f, X.m, X.zoom, nC, spare, own(), JSON.stringify(X.w?.[X.f] ?? 0)].join('|'), g = $('xg');
    if (now !== shape) {
      const st = sc.scrollTop, sl = sc.scrollLeft;
      g.innerHTML = headHtml(); trs = []; drawn = []; marked = null; shape = now;
      g.style.width = tableW() + 'px'; paperW();
      g.style.fontSize = (14.5 * X.zoom).toFixed(1) + 'px';
      fillRows(); sc.scrollTop = st; sc.scrollLeft = sl;
    } else fillRows();
    X.r = xy(X.r, 0, nR - 1); X.r2 = xy(X.r2, 0, nR - 1); X.c = xy(X.c, 0, nC - 1); X.c2 = xy(X.c2, 0, nC - 1);
    marked = null; hits = null;
    if (!kept) { X.r = X.r2 = 0; X.c2 = X.c; }
    paintSel();
    if (!kept) XL.edit?.gone?.();
  }
  /* What was chosen, by the ids of its cells, as it was drawn last. */
  let seat = null;
  function sit() {
    const g = rng(), ids = [];
    for (let r = g.r; r <= g.r2; r++) for (let c = g.c; c <= g.c2; c++) ids.push(sheet.rows[r]?.cells[c]?.id ?? '');
    return { who: S.account?.email, at: [X.f, X.m, X.r, X.c, X.r2, X.c2].join(), a: sheet.rows[X.r]?.cells[X.c]?.id, b: sheet.rows[X.r2]?.cells[X.c2]?.id, ids: ids.join('\n') };
  }
  /* Another device added or removed a row: the selection stays on its customer, and what is typed next does not land on another one.
     false: what was chosen is not in the table any more, or another customer came into it. Then no customer is chosen: a press of
     Delete, or a number that is typed on, would change the money of the one who took the place. */
  function follow() {
    const was = seat, now = sit();
    if (!was || want || was.who !== now.who || was.at !== now.at || was.ids === now.ids || XL.edit?.cell?.()) return true; // a cell that is typed in follows by itself
    const place = (id, r, c) => { if (!id) return [r, c]; for (let i = 0; i < sheet.rows.length; i++) { const k = sheet.rows[i].cells.findIndex(x => x.id === id); if (k >= 0) return [i, k]; } return null; };
    const p = place(was.a, X.r, X.c), q = place(was.b, X.r2, X.c2);
    if (p && q) [X.r, X.c, X.r2, X.c2] = [...p, ...q];
    return !!p && !!q && sit().ids === was.ids;
  }
  function fillRows() {
    const body = $('xg').tBodies[0], html = [], h = [];
    for (let r = 0; r < nR; r++) { html[r] = rowHtml(r); h[r] = rowH(r); }
    const tr = r => `<tr style="height:${h[r]}px"${r < sheet.frozen ? ' class="frz"' : ''}>${html[r]}</tr>`;
    if (!trs.length) body.innerHTML = html.map((_, r) => tr(r)).join('');
    else {
      for (let r = 0; r < Math.min(nR, trs.length); r++) if (drawn[r] !== h[r] + html[r]) { trs[r].style.height = h[r] + 'px'; trs[r].innerHTML = html[r]; }
      if (nR > trs.length) body.insertAdjacentHTML('beforeend', html.slice(trs.length).map((_, i) => tr(trs.length + i)).join(''));
      for (let r = trs.length - 1; r >= nR; r--) trs[r].remove();
    }
    trs = [...body.rows];
    lower(trs.filter((_, r) => drawn[r] !== h[r] + html[r]));
    drawn = html.map((x, r) => h[r] + x);
  }

  /* The file makes a row of «לקוחות» high by counting letters. Where all of it fits in one line here, the row is as low as the others. */
  function lower(list) {
    if (X.f !== 'cust') return;
    const low = Math.round(20.1 * 4 / 3 * X.zoom), high = list.map(tr => [tr, tr.style.height, sheet.rows[tr.sectionRowIndex]]).filter(([, was, row]) => row && parseInt(was) > low && !row.cells.some(x => x.size));
    for (const [tr] of high) tr.style.height = low + 'px';
    const more = high.filter(([tr]) => tr.offsetHeight > low + 2);
    for (const [tr, was] of more) tr.style.height = was;
  }

  /* ---------- the selection ---------- */
  const box = (a, b) => {
    const k = scale(), P0 = $('xw').getBoundingClientRect(), p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    const l = Math.min(p.left, q.left), r = Math.max(p.right, q.right), t = Math.min(p.top, q.top), bt = Math.max(p.bottom, q.bottom);
    return { r: (P0.right - r) / k, t: (t - P0.top) / k, w: (r - l) / k, h: (bt - t) / k };
  };
  /* the frame sits on the grid lines around the cells, like Excel's */
  function place(el, r, c, r2, c2) {
    const a = td(r, c), z = td(r2, c2);
    if (!a || !z) { el.hidden = true; return null; }
    const b = box(a, z);
    el.style.right = b.r - 2 + 'px'; el.style.top = b.t - 2 + 'px'; el.style.width = b.w + 3 + 'px'; el.style.height = b.h + 3 + 'px';
    return b;
  }
  const inside = (g, r, c) => g && r >= g.r && r <= g.r2 && c >= g.c && c <= g.c2;
  /* only cells that joined or left the selection are touched, so dragging over a long sheet stays smooth */
  function mark(was, g) {
    const head = $('xg').tHead.rows[0].cells, many = x => x && (x.r !== x.r2 || x.c !== x.c2);
    const w = many(was) ? was : null, n = many(g) ? g : null;
    const each = (a, b, on) => { if (a) for (let r = a.r; r <= a.r2; r++) for (let c = a.c; c <= a.c2; c++) if (!inside(b, r, c)) td(r, c)?.classList.toggle('in', on); };
    each(w, n, false); each(n, w, true);
    if (was) { td(was.ar, was.ac)?.classList.remove('act'); for (let c = was.c; c <= was.c2; c++) if (c < g.c || c > g.c2) head[c + 1]?.classList.remove('hs'); for (let r = was.r; r <= was.r2; r++) if (r < g.r || r > g.r2) trs[r]?.cells[0].classList.remove('hs'); }
    td(g.ar, g.ac).classList.add('act');
    for (let c = g.c; c <= g.c2; c++) head[c + 1].classList.add('hs');
    for (let r = g.r; r <= g.r2; r++) trs[r].cells[0].classList.add('hs');
  }
  function paintSel() {
    if (!sheet || !trs.length) return;
    const g = rng();
    if (!marked) for (const e of $('xg').querySelectorAll('.in,.act,.hs')) e.classList.remove('in', 'act', 'hs');
    mark(marked, g); marked = g;
    const b = place($('xsel'), g.r, g.c, g.r2, g.c2), hd = $('xhd');
    hd.style.right = b.r + b.w - 4 + 'px'; hd.style.top = b.t + b.h - 4 + 'px';
    $('xname').value = L(X.c) + (X.r + 1);
    const fx = $('xfx'), several = cur().k === 'papers';
    if (document.activeElement !== fx) fx.value = cur().raw ?? '';
    /* several certificates stand in the order of the cell, and one alone stays where every number is */
    fx.dir = several ? 'rtl' : 'auto'; fx.style.textAlign = several && !/\d\D+\d/.test(fx.value) ? 'left' : '';
    marks(); status(); strip();
    const q = s => $('xrib').querySelector(`[data-x="${s}"]`);
    q('undo').disabled = !sheet.canUndo; q('redo').disabled = !sheet.canRedo;
    seat = sit();
    XL.edit?.painted?.();
  }
  function select(r, c, r2 = r, c2 = c, { scroll = false } = {}) {
    if (!sheet) return;
    XL.edit?.chosen?.();
    X.r = xy(r, 0, nR - 1); X.c = xy(c, 0, nC - 1); X.r2 = xy(r2, 0, nR - 1); X.c2 = xy(c2, 0, nC - 1);
    paintSel(); if (scroll) reveal();
  }
  function reveal(r = X.r2, c = X.c2) {
    const e = td(r, c); if (!e) return;
    const sc = $('xs'), a = e.getBoundingClientRect(), b = sc.getBoundingClientRect(), k = scale();
    const frz = r >= sheet.frozen && sheet.frozen ? td(0, 0).getBoundingClientRect().height : 0;
    const top = b.top + HEADH * k + frz, right = b.right - HEADW * k, bottom = b.top + sc.clientHeight * k, left = b.right - sc.clientWidth * k;
    if (a.top < top) sc.scrollTop -= (top - a.top) / k; else if (a.bottom > bottom) sc.scrollTop += (a.bottom - bottom) / k;
    if (a.right > right) sc.scrollLeft += (a.right - right) / k; else if (a.left < left) sc.scrollLeft -= (left - a.left) / k;
    XL.edit?.scrolled?.();
  }
  /* the selected cells that belong to the file, without the empty grid around it */
  function cells() {
    const g = rng(), out = [];
    for (let r = g.r; r <= Math.min(g.r2, sheet.rows.length - 1); r++) out.push(sheet.rows[r].cells.slice(g.c, g.c2 + 1));
    return out;
  }

  /* ---------- the bottom bar and the strip above the grid ---------- */
  function status() {
    const g = rng(), many = g.r !== g.r2 || g.c !== g.c2;
    /* like Excel's own bar: a calculator over the numbers that are shown and selected, and nothing is taken from it */
    let cnt = 0, n = 0, s = 0;
    if (many) for (const row of cells()) for (const x of row) { if (x.t === '' || x.t == null) continue; cnt++; const v = x.num && !x.hidden ? Number(String(x.raw).replace(/[₪,\s]/g, '')) : NaN; if (Number.isFinite(v)) { n++; s += v; } }
    const no = XL.edit?.unsaved?.();
    /* The buttons that end the typing. They go a moment later: «הבא» opens the next cell at once, and the grid would jump between the two. */
    if (PHONE.matches && XL.edit?.mode?.()) $('xlp').classList.add('typing');
    else if (PHONE.matches) setTimeout(() => { if (!XL.edit?.mode?.()) $('xlp')?.classList.remove('typing'); });
    $('xstat').innerHTML = `<span>${esc(XL.edit?.mode?.() || 'מוכן')}</span>`
      + (no ? `<span class="sv no" role="status">${ic('info', 13)}<span>${esc(no)}</span>${XL.edit.canResend() ? '<button type="button" class="lnk" data-x="resend">נסה שוב</button><button type="button" class="lnk" data-x="giveup">ותר</button>' : ''}</span>`
        : XL.edit?.slow?.() ? '<span class="sv">שומר…</span>' : `<span class="sv">${ic('check', 13)}כל שינוי נשמר, ומעדכן גם את האפליקציה</span>`)
      + (n > 1 ? `<span>ממוצע: ${fmt(s / n)}</span><span>ספירה: ${cnt}</span><span>סכום: ${fmt(s)}</span>` : cnt > 1 ? `<span>ספירה: ${cnt}</span>` : '')
      + `<span class="zm"><button type="button" data-x="zout" aria-label="הקטן">−</button><span>${Math.round(X.zoom * 100)}%</span><button type="button" data-x="zin" aria-label="הגדל">+</button></span>`;
  }
  /* which deliveries are behind a sum: the column says whose money it is */
  function sumOf(x) {
    const c = X.c;
    if (X.f === 'cash') return ['recv', ...KEYS][c - 2];
    if (X.f === 'det') return KEYS[(c - 2) / 2];
    return KEYS.find(k => String(cell(X.r, 1).t).includes(CO[k]));
  }
  /* on a phone they are a line of their own, that slides under the finger */
  const line = html => PHONE.matches ? `<span class="chs">${html}</span>` : html;
  function strip() {
    const x = cur(), el = $('xctx'), s = x.stop && byId(x.stop);
    const back = x.hidden ? '<button type="button" class="lnk" data-act="money">הצגת סכומים</button>' : x.man ? '<button type="button" class="lnk" data-x="auto">חזרה לערך האוטומטי</button>' : '';
    if (s) {
      const some = !s.paid && s.got > 0;
      const html = `<b>${esc(who(s))}</b><span class="mu">${dd(s.day)}</span>`
        + (s.priv > 0 ? `<span class="seg"><button type="button" data-x="paid" data-v="1" aria-pressed="${!!s.paid}">שולם</button><button type="button" data-x="paid" data-v="" aria-pressed="${!s.paid}">לא שולם</button></span>` : '')
        + (some ? `<span class="mu">התקבלו ${nis(s.got)} מתוך ${nis(s.priv)}</span>` : '')
        + `<label><input type="checkbox" id="xreq" ${s.req ? 'checked' : ''}> ${MARK.asked}</label>${back}
        <button type="button" class="lnk" data-x="openstop" style="margin-inline-start:auto">פתח את האספקה ${ic('chevL', 14)}</button>`;
      /* the same buttons stay, so a press that is in its middle is not lost */
      if (el._html !== html || !$('xreq')) { el.innerHTML = html; el._html = html; $('xreq').onchange = e => XL.edit.ribbon('req', e.target); }
      $('xreq').checked = !!s.req;
    } else if (x.k === 'sum') {
      const k = sumOf(x), ps = k ? parts(k, X.f === 'cust' ? X.m : x.day) : [];
      el.innerHTML = (ps.length ? `<span class="mu">התא מסכם ${many(ps.length, 'אספקה אחת', 'אספקות')}:</span>`
        + line(ps.slice(0, 4).map(p => `<span class="chip">${esc(who(p))} · ${nis(k === 'recv' ? p.got : p.cos[k])}</span>`).join('') + (ps.length > 4 ? `<span class="mu">ועוד ${ps.length - 4}</span>` : ''))
        : '<span class="mu">אין אספקות מאחורי התא הזה.' + (x.hidden ? '' : ' מה שייכתב כאן יירשם ליום, בלי לקוח.') + '</span>')
        + (x.man ? '<span class="chip b">תיקון ידני</span>' : '') + back;
    } else if (x.papers?.length) {
      const of = p => byId(p.stop)?.kind ?? 'delivery';
      el.innerHTML = '<span class="mu">סוג התעודה:</span>' + line(x.papers.slice(0, 4).map(p => `<button type="button" class="chip" data-x="kindmenu" data-v="${esc(p.stop)}" title="שינוי הסוג של ${esc(p.t) || 'התעודה'}"><b class="${MARK_CLASS[of(p)]}">${esc(p.t) || 'בלי מספר'} ${KIND[of(p)]}</b> ${ic('chevD', 11)}</button>`).join('')
        + (x.papers.length > 4 ? `<span class="mu">ועוד ${x.papers.length - 4}</span>` : '')) + back;
    } else if (x.k === 'papers') el.innerHTML = '<span class="mu">מספרי התעודות של היום. הצבע נקבע לפי סוג התעודה, כמו במקרא.</span>' + back;
    else el.innerHTML = `<span class="mu">${x.edit ? (PHONE.matches ? 'לחיצה נוספת פותחת את התא לכתיבה.' : 'הקלדה כותבת ישר בתא. לחיצה ימנית פותחת עוד פעולות.') : x.num ? 'הסכום הזה מתעדכן לבד.' : x.id && x.t ? 'התא הזה מתמלא לבד.' : 'אין מה למלא בתא הזה.'}</span>` + back;
  }

  /* ---------- the ribbon and the tabs ---------- */
  function ribbon() {
    const b = (x, icon, title) => `<button type="button" class="xb" data-x="${x}" title="${title}" aria-label="${title}">${ic(icon, 17)}</button>`, g = s => `<div class="g">${s}</div>`;
    const t = (x, ch, title, st) => `<button type="button" class="xb t" data-x="${x}" title="${title}" aria-label="${title}"${st ? ` style="${st}"` : ''}>${ch}</button>`;
    $('xrib').innerHTML =
      g(b('undo', 'undo', 'בטל (Ctrl+Z)') + b('redo', 'redo', 'בצע שוב (Ctrl+Y)'))
      + g(b('paste', 'paste', 'הדבק את מה שהועתק כאן. מהמקלדת: Ctrl+V') + b('cut', 'cut', 'גזור (Ctrl+X)') + b('copy', 'copy', 'העתק (Ctrl+C)') + b('painter', 'brush', 'מברשת עיצוב: העתקת העיצוב לתאים אחרים'))
      + g(`<select id="xfs" aria-label="גודל גופן" title="גודל גופן">${[9, 10, 11, 12, 14, 16, 18].map(n => `<option${n === 11 ? ' selected' : ''}>${n}</option>`).join('')}</select>`
        + t('b', 'B', 'מודגש (Ctrl+B)') + t('i', 'I', 'נטוי (Ctrl+I)', 'font-style:italic;font-family:Georgia,serif') + t('u', 'U', 'קו תחתון (Ctrl+U)', 'text-decoration:underline'))
      + g(`<button type="button" class="xb col" data-x="fill" title="צבע מילוי" aria-label="צבע מילוי">${ic('bucket', 16)}<span class="bar" id="xfillbar" style="background:#FFF2CC"></span></button><button type="button" class="xb dd" data-x="fillmenu" aria-label="עוד צבעי מילוי">${ic('chevD', 12)}</button>`
        + `<button type="button" class="xb col" data-x="ink" title="צבע גופן" aria-label="צבע גופן">${ic('fontA', 16)}<span class="bar" id="xinkbar" style="background:#FF0000"></span></button><button type="button" class="xb dd" data-x="inkmenu" aria-label="עוד צבעי גופן">${ic('chevD', 12)}</button>`)
      + g(b('alR', 'alR', 'יישור לימין') + b('alC', 'alC', 'מרכוז') + b('alL', 'alL', 'יישור לשמאל'))
      + '<div class="g" role="group" aria-label="סימונים" id="xmarks"></div>';
    marks();
    $('xfs').onchange = e => XL.edit?.ribbon?.('size', { dataset: { v: e.target.value } }); // as it is now: writing an open cell draws the buttons again
  }
  /* each table has its own. The buttons are drawn only when the table is another one, so a press that is in its middle is not lost */
  function marks() {
    const el = $('xmarks'); if (!el || el.dataset.f === X.f) return;
    el.dataset.f = X.f;
    el.innerHTML = MARKS[X.f].map(k => `<button type="button" class="xq" data-x="mark" data-v="${k}" title="סימון: ${MARK[k]} (Alt+${Object.keys(MARK).indexOf(k) + 1})">${markH(k)}</button>`).join('')
      + '<button type="button" class="xq" data-x="quick" data-v="" title="ללא צבע שנבחר ביד (Alt+0)"><i class="no"></i>ללא צבע</button>';
  }
  const fileTabs = () => ORDER.map(k => `<button type="button" class="ft" role="tab" data-xf="${k}" aria-selected="${k === X.f}" title="${FILES[k].name(yearOf(X.m))}.xlsx">${ic('xls', 17)}${FILES[k].name(yearOf(X.m))}</button>`).join('');
  function tabs() {
    keepAddr();
    const t = $('xtabs'), y = yearOf(X.m);
    $('xlp').querySelector('.fts').innerHTML = fileTabs();
    const tab = (m, text, on) => `<button type="button" role="tab" data-xm="${m}" aria-selected="${on}">${text}</button>`;
    t.innerHTML = tab((y - 1) * 100 + 12, `‹ ${y - 1}`, false)
      + [...Array(12)].map((_, i) => tab(y * 100 + i + 1, FILES[X.f].tab + pad(i + 1) + '.' + pad(y % 100), y * 100 + i + 1 === X.m)).join('')
      + (y < dayY(TODAY) ? tab((y + 1) * 100 + 1, `${y + 1} ›`, false) : '');
    centerTab();
  }
  function centerTab() {
    const t = $('xtabs'), a = t.querySelector('[aria-selected=true]').getBoundingClientRect(), b = t.getBoundingClientRect();
    t.scrollLeft += (a.left + a.width / 2 - b.left - b.width / 2) / scale();
  }

  /* ---------- a month is loaded before it is drawn, and a month that did not load never looks empty ---------- */
  function load(m) {
    /* signing out, or into another account, empties the engine */
    if (S.account?.email !== seen.who || S.from > seen.from) loads = {};
    seen = { who: S.account?.email, from: S.from };
    const l = loads[m];
    if (l === true) { cover(null); return true; }
    if (!l) {
      const mine = loads[m] = { busy: true };
      ENGINE.ensure(m, m).catch(() => ({ ok: false })).then(r => {
        if (loads[m] !== mine) return;
        loads[m] = r.ok ? true : { message: r.message || 'הנתונים לא נטענו. בדוק חיבור ונסה שוב.' };
        if (here() && U.xl.m === m) show();
      });
    }
    sheet = null; shape = ''; trs = []; $('xg').innerHTML = '';
    cover(loads[m], m);
    return false;
  }
  function cover(l, m) {
    const v = $('xload'), w = $('xw');
    v.hidden = !l; w.hidden = !!l; $('xs').ariaBusy = l?.busy ? 'true' : 'false';
    if (!l) return;
    v.innerHTML = l.busy ? `<div class="empty">טוען את ${mtitle(m)}…</div>`
      : `<div class="empty"><p>${esc(l.message)}</p><button type="button" class="btn" data-x="again">נסה שוב</button></div>`;
    $('xctx').innerHTML = ''; $('xstat').innerHTML = ''; $('xname').value = ''; $('xfx').value = '';
    for (const b of $('xrib').querySelectorAll('[data-x=undo],[data-x=redo]')) b.disabled = true;
  }

  /* ---------- going to a place ---------- */
  /* after the sheet is there: to the cells that were asked for, or to the first one */
  function show() {
    paint();
    if (!sheet) return;
    const w = want; want = null;
    if (w) { const p = w(); if (p) return select(...p, { scroll: true }); }
    reveal();
  }
  const rowWith = test => sheet ? sheet.rows.findIndex(row => row.cells.some(test)) : -1;
  /* the cells of a stop or of a day in the open sheet, or null */
  function find1({ stop, day }) {
    const s = stop && byId(stop);
    let r = s ? rowWith(x => x.stop === stop) : -1;
    if (r > 0 && X.f === 'cust') return [r, 1, r, own() - 1];
    if (s && r < 0) day ??= s.day;
    if (r < 0 && day) r = rowWith(x => x.day === day && (X.f !== 'cust' || x.stop));
    return r > 0 ? [r, X.f === 'cash' ? 2 : 1, r, own() - 1] : null;
  }
  /* Other screens open a sheet at a day, a delivery, or cells: XL.open('cust', {stop: id}), XL.open('cash', {day}), XL.open('cash', {m, sel: [r, c, r2, c2]}).
     A delivery without a row of its own in «לקוחות» is shown in «פירוט», on its day. */
  function open(f, o = {}) {
    if (here() && !stopTyping()) return;
    const s = o.stop && byId(o.stop), m = o.m ?? (s ? monOf(s.day) : o.day ? monOf(o.day) : monOf(TODAY));
    const sel = o.sel ?? (o.r != null ? [o.r, o.c, o.r2, o.c2] : null);
    if (s && f === 'cust' && !(s.priv > 0 && s.kind !== 'transfer')) f = 'det';
    U.xl = { ...U.xl, f, m, r: 1, c: 1, r2: 1, c2: 1 };
    want = () => sel ?? find1(o);
    go('tables');
  }
  /* it was said about another sheet */
  const NO_TODAY = 'עוד אין בגיליון הזה שורה של היום.';
  const unsayToday = () => { if ($('toast').firstElementChild?.textContent === NO_TODAY) unsay(); };
  function turn(patch) {
    if (!stopTyping()) return;
    unsayToday();
    XL.edit?.chosen?.();
    Object.assign(X, patch); X.r = X.r2 = 1; if (patch.f) X.c = X.c2 = X.f === 'cust' ? 1 : 2; else X.c2 = X.c;
    $('xs').scrollTop = 0; $('xs').scrollLeft = 0; $('xfindn').textContent = '';
    tabs(); show(); focus();
  }
  function today() {
    if (!stopTyping()) return;
    unsayToday();
    XL.edit?.chosen?.(); X.m = monOf(TODAY); tabs();
    want = () => {
      const p = find1({ day: TODAY });
      if (!p) say(NO_TODAY);
      return p;
    };
    show(); focus();
  }

  /* ---------- finding in the sheet ---------- */
  function seek(dir = 0) {
    const s = $('xfind').value.trim().toLowerCase(), out = $('xfindn');
    if (!s || !sheet) { out.textContent = ''; return; }
    if (hits?.s !== s) {
      hits = Object.assign([], { s });
      sheet.rows.forEach((row, r) => row.cells.forEach((x, c) => { if (String(x.t).toLowerCase().includes(s) || String(x.raw).toLowerCase().includes(s)) hits.push([r, c]); }));
    }
    if (!hits.length) { out.textContent = 'לא נמצא'; return; }
    const after = ([r, c], eq) => r > X.r || (r === X.r && (eq ? c >= X.c : c > X.c));
    let i = dir < 0 ? hits.findLastIndex(([r, c]) => r < X.r || (r === X.r && c < X.c)) : hits.findIndex(h => after(h, !dir));
    if (i < 0) i = dir < 0 ? hits.length - 1 : 0;
    const [r, c] = hits[i];
    select(r, c, r, c, { scroll: true });
    out.textContent = (i + 1) + ' מתוך ' + hits.length;
  }

  function find() { if (!stopTyping()) return; $('xfind').focus(); $('xfind').select(); }

  /* ---------- the Excel file ---------- */
  async function download(el) {
    if (getting) return;
    if (LOCK.on()) return LOCK.ask(() => { const b = document.querySelector('#xlp [data-x=download]'); if (b) download(b); });
    /* the value that is still typed in is in the file too, and one that was refused has to be settled first */
    if (await XL.edit?.stop?.() === false) return;
    if (getting) return;
    getting = true; el.disabled = true; el.querySelector('span').textContent = 'מכין את הקובץ…';
    let r;
    try { r = await ENGINE.excel(X.f, yearOf(X.m)); } catch { /* said below */ }
    getting = false;
    const b = document.querySelector('#xlp [data-x=download]');
    if (b) { b.disabled = false; b.querySelector('span').textContent = 'הורד כאקסל'; }
    if (r?.locked) return LOCK.ask();
    if (!r?.bytes) return say(r?.message || 'הקובץ לא ירד. נסה שוב.');
    BOOKS.save(r);
  }

  /* ---------- commands of this file. All the others, and whatever is saved, are sheet-edit.js's: its line says what was not ---------- */
  const zoom = by => { X.zoom = xy(+(X.zoom + by).toFixed(2), .6, 1.6); paint(); reveal(); };
  const CMD = {
    zin: () => zoom(.1), zout: () => zoom(-.1), today,
    again: () => { delete loads[X.m]; show(); },
    download: (v, el) => download(el),
    all3: () => BOOKS.three(yearOf(X.m)),
    openstop: () => { if (cur().stop) openStop(cur().stop); },
  };

  /* ---------- the mouse ---------- */
  function to(e) {
    const el = e.target.closest?.('td,th'); if (!el || !$('xg').contains(el)) return null;
    return { r: el.dataset.r ?? el.dataset.row, c: el.dataset.c ?? el.dataset.col, all: el.dataset.all };
  }
  function down(e) {
    second = null;
    if (e.button || e.target === $('xed') || !sheet) return;
    if (e.target.closest('.xhd')) { e.preventDefault(); if (stopTyping()) drag = { how: 'fill', from: rng() }; return; }
    const rz = e.target.closest('.rz');
    if (rz) { e.preventDefault(); if (stopTyping()) drag = { how: 'width', c: +rz.dataset.rz, x: e.clientX, w: colW(+rz.dataset.rz) }; return; }
    const p = to(e); if (!p) return;
    e.preventDefault();
    if (!stopTyping()) return;
    focus();
    if (p.all) { select(0, 0, nR - 1, nC - 1); return; }
    drag = { how: p.r == null ? 'col' : p.c == null ? 'row' : 'cell' };
    const far = e.shiftKey || reach;
    if (reach && saying && $('toast').textContent.startsWith(REACH)) unsay(); // it was done
    reach = false;
    second = !far && drag.how === 'cell' && X.r === +p.r && X.c === +p.c && X.r2 === X.r && X.c2 === X.c ? { r: X.r, c: X.c } : null;
    extend(p, !far);
  }
  /* carries the selection to p; fresh starts it there */
  function extend(p, fresh) {
    if (drag.how === 'col') { if (p.c == null) return; X.c2 = +p.c; if (fresh) X.c = X.c2; X.r = 0; X.r2 = nR - 1; }
    else if (drag.how === 'row') { if (p.r == null) return; X.r2 = +p.r; if (fresh) X.r = X.r2; X.c = 0; X.c2 = nC - 1; }
    else { if (p.r == null || p.c == null) return; X.r2 = +p.r; X.c2 = +p.c; if (fresh) { X.r = X.r2; X.c = X.c2; } }
    paintSel();
  }
  function over(e) {
    if (!drag || drag.how === 'width') return;
    const p = to(e); if (!p) return;
    if (drag.how !== 'fill') return extend(p);
    if (p.r == null || p.c == null) return;
    const f = drag.from, r = +p.r, c = +p.c, t = { r: f.r, c: f.c, r2: f.r2, c2: f.c2 };
    if (r > f.r2) t.r2 = r; else if (r < f.r) t.r = r; else if (c > f.c2) t.c2 = c; else if (c < f.c) t.c = c;
    drag.to = t.r === f.r && t.r2 === f.r2 && t.c === f.c && t.c2 === f.c2 ? null : t;
    const b = $('xfillb'); b.hidden = !drag.to; if (drag.to) place(b, t.r, t.c, t.r2, t.c2);
  }
  /* a drag past the edge of the grid scrolls it and goes on choosing */
  function edge(e) {
    clearInterval(scroller);
    if (!['cell', 'row', 'col'].includes(drag?.how)) return;
    const b = $('xs').getBoundingClientRect(), dr = e.clientY > b.bottom ? 1 : e.clientY < b.top ? -1 : 0, dc = e.clientX < b.left ? 1 : e.clientX > b.right ? -1 : 0;
    if ((!dr || drag.how === 'col') && (!dc || drag.how === 'row')) return;
    scroller = setInterval(() => {
      if (drag.how !== 'col') X.r2 = xy(X.r2 + dr, 0, nR - 1);
      if (drag.how !== 'row') X.c2 = xy(X.c2 + dc, 0, nC - 1);
      paintSel(); reveal(drag.how === 'col' ? X.r : X.r2, drag.how === 'row' ? X.c : X.c2);
    }, 40);
  }
  function widen(e) {
    ((X.w ||= {})[X.f] ||= {})[drag.c] = Math.max(20, Math.round(drag.w - (e.clientX - drag.x) / scale() / X.zoom));
    $('xg').querySelectorAll('col')[drag.c + 1].style.width = zw(drag.c) + 'px';
    $('xg').style.width = tableW() + 'px'; paintSel();
  }

  /* what is bound once, for the life of the page */
  function bind() {
    bound = true;
    /* A copy of the row of the headings goes under the letters, which are printed on every page. The rows themselves do not move. */
    const again = () => $('xg')?.querySelector('tr.again')?.remove();
    addEventListener('beforeprint', () => { again(); if (sheet?.frozen && trs.length) $('xg').tHead.insertAdjacentHTML('beforeend', `<tr class="again" style="height:${trs[0].style.height}">${trs[0].innerHTML}</tr>`); });
    addEventListener('afterprint', again);
    document.addEventListener('mousedown', e => { if (e.target.closest('[data-x]') && !e.target.closest('input,select,label') && here()) e.preventDefault(); });
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-x]');
      if (!b || !here() || b.disabled || b.closest('#modal')) return;
      if (CMD[b.dataset.x]) { if (stopTyping()) CMD[b.dataset.x](b.dataset.v, b); } else XL.edit?.ribbon?.(b.dataset.x, b);
    });
    document.addEventListener('mousemove', e => { if (!drag) return; if (drag.how === 'width') widen(e); else edge(e); });
    document.addEventListener('mouseup', () => {
      const d = drag; drag = null; clearInterval(scroller);
      if (!d || !here()) return;
      if (d.how === 'width') { paint(); return; }
      if (d.how !== 'fill') { XL.edit?.picked?.(); return; }
      $('xfillb').hidden = true;
      if (d.to) XL.edit?.fill?.({ r: d.from.r, c: d.from.c, r2: d.from.r2, c2: d.from.c2 }, d.to);
    });
    document.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.code !== 'KeyF' || !here() || !$('modal').hidden) return;
      e.preventDefault(); find();
    });
  }
  /* registered before main.js, so it runs before the next screen is drawn */
  addEventListener('hashchange', () => { if ($('xs') && route() !== 'tables') XL.edit?.stop?.(); });

  function mount() {
    X = U.xl; shape = ''; trs = []; drag = second = null; reach = false;
    if (!bound) bind();
    ribbon(); tabs(); show();
    const xs = $('xs');
    /* a wider or narrower window gets more or fewer empty columns */
    let wide = xs.clientWidth, tall = xs.clientHeight;
    watch?.disconnect();
    watch = new ResizeObserver(() => {
      if (!xs.isConnected) return;
      if (xs.clientWidth !== wide) { wide = xs.clientWidth; paint(); centerTab(); }
      /* the keyboard of a phone, or what is under the table, took a part of it: the chosen cell stays in sight if it was */
      const was = tall; tall = xs.clientHeight;
      if (PHONE.matches && tall < was && sheet && (XL.edit?.cell?.() || td(X.r, X.c)?.getBoundingClientRect().bottom - xs.getBoundingClientRect().top <= was)) reveal(X.r, X.c);
    });
    watch.observe(xs);
    xs.onmousedown = down;
    xs.onmouseover = over;
    /* a second tap on the chosen cell opens it. It is the click and not the press: only then does an iPhone bring up its keyboard. */
    xs.onclick = () => { const p = second; second = null; if (p && XL.edit?.finger?.()) XL.edit.tap(p.r, p.c); };
    xs.ondblclick = e => { if (XL.edit?.finger?.()) return; const p = to(e); if (p?.r != null && p.c != null && e.target !== $('xed')) XL.edit?.dbl?.(+p.r, +p.c); };
    xs.oncontextmenu = e => {
      const p = to(e); if (!XL.edit?.menu || p?.r == null || p.c == null) return;
      e.preventDefault();
      /* a change is on its way: the menu opens after it, on the cell that was pressed */
      if (!stopTyping()) return;
      if (!inside(rng(), +p.r, +p.c)) select(+p.r, +p.c);
      if (XL.edit.waiting?.()) { const { clientX, clientY } = e; focus(); XL.edit.wait(() => XL.edit.menu(clientX, clientY)); return; }
      focus(); XL.edit.menu(e.clientX, e.clientY);
    };
    xs.onkeydown = e => { if (e.target === xs && sheet && !((e.ctrlKey || e.metaKey) && e.code === 'KeyF')) XL.edit?.key?.(e); };
    $('xfind').oninput = () => seek();
    $('xfind').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); seek(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.preventDefault(); focus(); } };
    $('xname').onfocus = () => $('xname').select();
    $('xname').onkeydown = e => {
      e.stopPropagation();
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      e.preventDefault();
      const m = e.key === 'Enter' && $('xname').value.trim().toUpperCase().match(/^([A-Z]{1,2})(\d{1,4})$/);
      focus(); if (m) { const r = +m[2] - 1, c = [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1; select(r, c, r, c, { scroll: true }); } else if (sheet) paintSel();
    };
    $('xlp').onclick = e => {
      const f = e.target.closest('[data-xf]'), m = e.target.closest('[data-xm]');
      if (f) turn({ f: f.dataset.xf }); else if (m) turn({ m: +m.dataset.xm });
    };
    focus();
  }
  function html() {
    X = U.xl;
    const small = PHONE.matches;
    const b = (x, icon, text, title, more = '') => `<button type="button" class="btn sm" data-x="${x}" title="${title}"${more}>${ic(icon, 15)}<span>${text}</span></button>`;
    return `<div class="xlp" id="xlp">
      <div class="xfiles"><div class="fts" role="tablist">${fileTabs()}</div>
        <div class="xfind"><input id="xfind" placeholder="חיפוש בגיליון" aria-label="חיפוש בגיליון" autocomplete="off" dir="auto"><small id="xfindn"></small>${small ? `<button type="button" class="ib" data-xt="found" aria-label="התוצאה הבאה">${ic('chevD', 20)}</button><button type="button" class="ib" data-xt="nofind" aria-label="סגור את החיפוש">${ic('x', 20)}</button>` : ''}</div>
        ${b('today', 'cal', 'היום', 'לשורה של היום')}
        ${b('keys', 'kbd', 'קיצורים', 'קיצורי מקלדת')}
        ${b('copyall', 'copy', 'העתק את הגיליון', 'העתקת הגיליון כולו, להדבקה באקסל')}
        ${typeof ENGINE.excel === 'function' ? b('download', 'down', getting ? 'מכין את הקובץ…' : 'הורד כאקסל', 'הורדת קובץ האקסל, עם כל חודשי השנה', getting ? ' disabled' : '') + b('all3', 'xls', BOOKS.label(), 'הורדה של שלושת קובצי האקסל של השנה יחד', BOOKS.busy() ? ' disabled' : '') : ''}</div>
      <div class="xrib" id="xrib"></div>
      <div class="xfx"><input id="xname" aria-label="כתובת התא" autocomplete="off"><span class="fx">fx</span><input id="xfx" aria-label="תוכן התא" autocomplete="off" dir="auto">${small ? '<button type="button" class="xm" data-x="cellmenu" aria-label="עוד פעולות" aria-haspopup="menu">⋮</button>' : ''}</div>
      <div class="xctx" id="xctx"></div>
      <div class="xs" id="xs" tabindex="0" aria-label="גיליון"><div class="xw" id="xw"><table class="xg" id="xg"></table>
        <div class="xsel" id="xsel"></div><div class="xhd" id="xhd"></div><div class="xants" id="xants" hidden></div><div class="xfill" id="xfillb" hidden></div>
        <textarea class="xed" id="xed" rows="1" aria-label="עריכת תא" autocomplete="off" spellcheck="false"></textarea></div><div id="xload" hidden></div></div>
      <div class="xtabs" id="xtabs" role="tablist"></div>
      <div class="xstat" id="xstat"></div>${small ? `
      <div class="xgo">${[['cancel', 'ביטול'], ['down', 'למטה'], ['next', 'הבא'], ['done', 'סיום']].map(([k, t]) => `<button type="button" class="btn${k === 'done' ? ' pri' : ''}" data-xt="${k}">${t}</button>`).join('')}</div>` : ''}</div>`;
  }
  return {
    html, mount, paint, paintSel, paintStatus: status, select, sel: rng, cell, cells, td, place, reveal, focus, scale, open, find, QUICK, MARKS,
    sheet: () => sheet, file: () => X.f, month: () => X.m, rows: () => nR, cols: () => nC, zoom: () => X.zoom,
    /* the row of a delivery in «לקוחות» of its month, or 0 when it has no row there */
    rowOf(id) { const s = byId(id); return s ? Math.max(0, ENGINE.sheet('cust', monOf(s.day)).rows.findIndex(r => r.cells.some(x => x.stop === id))) : 0; },
    /* the next press on a cell chooses everything up to it, as Shift does with the mouse */
    reach: () => { reach = true; say(REACH); }, seek,
    edit: null,
  };
})();
