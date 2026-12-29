'use strict';
/* The Excel files that leave the page, their earlier versions, the name of the mover, and «איך עובד היום».
     BOOKS.save(file)             {name, bytes} of the engine becomes a download
     BOOKS.three(year, button)    the three files of a year, one press. BOOKS.busy(): they are being made
     BOOKS.links()                the quiet line under «הגדרות» */

Object.assign(IC, { layers: '<path d="M12 3.5l9 5-9 5-9-5z"/><path d="M3.5 13l8.5 4.7 8.5-4.7"/>' });

const BOOKS = (() => {
  const KINDS = [['cash', 'תזרים'], ['det', 'פירוט'], ['cust', 'לקוחות']];
  /* Two downloads in one moment are one to some browsers. */
  const GAP_MS = 400;
  const THREE = 'שלושת הקבצים', MAKING = 'מכין את הקבצים…';
  let making = false, asked = false;

  function save({ name, bytes }) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  const button = () => document.querySelector('#xlp [data-x=all3]');
  function paint() {
    const b = button();
    if (b) { b.disabled = making; b.querySelector('span').textContent = making ? MAKING : THREE; }
  }
  /* All three are made of one reading before the first one leaves, so there is never a part of them. */
  async function three(year) {
    if (making) return;
    if (LOCK.on()) return LOCK.ask(() => three(year));
    /* the value that is still typed in is in the files too, and one that was refused has to be settled first */
    if (await XL.edit?.stop?.() === false || making) return;
    const by = person, mine = () => person === by && phase === 'ok';
    making = true; paint();
    let r;
    try { r = await ENGINE.excelAll(year); } catch { /* said below */ }
    making = false; paint();
    if (!mine()) return;
    if (r?.locked || LOCK.on()) return LOCK.ask(() => three(year));
    if (!r?.files) return say(r?.message || 'הקבצים לא ירדו. נסה שוב.');
    /* The sums can be locked, or the person can leave, between one file and the next. */
    const leave = ([f, ...rest]) => {
      if (!mine()) return;
      if (LOCK.on()) return say('הסכומים ננעלו, ולכן לא כל הקבצים ירדו. פתח אותם ולחץ שוב על «שלושת הקבצים».');
      save(f);
      if (rest.length) setTimeout(leave, GAP_MS, rest);
    };
    leave(r.files);
    /* the browser asks once for a site, and a few seconds may not be enough to find where */
    if (asked) return say('שלושת הקבצים יורדים.');
    asked = true;
    say('שלושת הקבצים יורדים. אם הדפדפן שואל אם לאפשר כמה הורדות, אשר. בלי אישור יורד רק הראשון.', { label: 'הבנתי', stay: true, run() {} });
  }

  /* A window that is only read. */
  function read(title, body) {
    form(title, body, 'סגור', () => true);
    const f = $('modal').firstElementChild;
    f.querySelector('.acts [data-x]').remove();
    f.querySelector('.acts .pri').focus({ preventScroll: true });
    return f;
  }

  /* ---------- earlier versions ---------- */
  function versions() {
    if (LOCK.on()) return LOCK.ask(versions);
    const f = read('גרסאות של האקסל', '<div class="hint">גרסה אחת לכל יום, 62 הימים האחרונים. בכל קובץ יש חודש אחד, כמו שהיה באותו יום.</div><div class="hint" id="bk-e" role="alert" style="color:var(--dngT)" hidden></div><div id="bk-l"></div>');
    const list = f.querySelector('#bk-l'), err = f.querySelector('#bk-e');
    const tell = text => { err.textContent = text; err.hidden = !text; };
    async function load() {
      tell(''); list.innerHTML = '<div class="empty" role="status" aria-busy="true">טוען את הגרסאות…</div>';
      let r;
      try { r = await ENGINE.excelVersions(); } catch { /* said below */ }
      if (!isUp(f)) return;
      if (r?.locked) { list.innerHTML = AGAIN; return LOCK.ask(load); }
      if (!r?.ok) { tell(r?.message || 'הגרסאות לא נטענו. בדוק חיבור לאינטרנט.'); list.innerHTML = AGAIN; return; }
      list.innerHTML = r.items.length ? `<div class="frame rows" style="max-height:min(420px,50vh);overflow:auto">${r.items.map(row).join('')}</div>` : '<div class="empty">עוד אין גרסאות. הראשונה נשמרת בסגירת יום.</div>';
    }
    const AGAIN = '<button type="button" class="btn sm" data-again="1">נסה שוב</button>';
    const row = v => `<div class="srow fix"><div class="sm"><b>${dlong(v.day)}</b><small>${mtitle(v.month)} · נשמר ב-${hm(v.at)}</small></div>${KINDS.map(([k, name]) =>
      `<button type="button" class="lnk" data-day="${v.day}" data-month="${v.month}" data-file="${k}" aria-label="${name}, ${dlong(v.day)}, ${mtitle(v.month)}">${name}</button>`).join('')}</div>`;
    let opening = false;
    async function get(b) {
      if (opening) return;
      opening = true; tell('');
      const text = b.textContent, by = person;
      b.textContent = 'פותח…';
      let r;
      try { r = await ENGINE.excelVersion(+b.dataset.day, +b.dataset.month, b.dataset.file); } catch { /* said below */ }
      opening = false; b.textContent = text;
      if (person !== by || !isUp(f)) return;   /* the window was closed: it is not wanted any more */
      if (r?.locked || LOCK.on()) return LOCK.ask(() => get(b));
      if (!r?.bytes) return tell(r?.message || 'הגרסה לא נפתחה. בדוק חיבור ונסה שוב.');
      save(r);
    }
    list.onclick = e => { const b = e.target.closest('button'); if (b?.dataset.again) load(); else if (b?.dataset.file) get(b); };
    load();
  }

  /* ---------- «איך עובד היום», as in the app, of what is done here ---------- */
  const steps = () => [
    'ביומן פותחים את תאריך החלוקה ומעלים אליו את התעודות. יום ההעלאה ויום החלוקה נפרדים.',
    'באישור תעודות בודקים את השדות. מה שלא קריא נשאל בעברית. רק תעודה שאושרה נכנסת למסלול.',
    'בתכנון היום קובעים שעת יציאה ונקודת יציאה, ואז «סדר מסלול». כשהוגדרה כתובת בית, היא תמיד אחרונה.',
    'השעות משוערות עד שלוחצים על «חשב זמנים». רק אז זמני הנסיעה נלקחים מ-Google.',
    'לחיצה על עצירה פותחת את הפרטים שלה, ומשם גם מתקנים אותם.',
    'מתוך העצירה פותחים הודעה ללקוח ב-WhatsApp, ושם לוחצים «שלח». בהודעת הערב הטווח הוא שעת ההגעה ועוד שעתיים.',
    `ביום עצמו לוחצים «התחל» ${inApp()}. אחרי האספקה לוחצים «רישום מסירה», ${inApp()} או כאן בתוך העצירה. כשכל העצירות נרשמו, לוחצים «סגור יום».`,
    'ב«גבייה» רואים מה עוד לא שולם, ומסמנים מה התקבל מלקוחות ומחברות.',
    'ב«טבלאות» רואים את שלוש הטבלאות של החודש. בוחרים תא ומקלידים כדי לתקן אותו, גם אחרי שהיום נסגר, והכול מתעדכן בהתאם. משם גם מורידים את שלושת קובצי האקסל, בלי נוסחאות.',
    ...(S.money ? ['הסכומים מוסתרים עד שמקלידים את הסיסמה שלהם, והם ננעלים שוב לבד.'] : []),
    'כל שינוי כאן נשמר בחשבון, ומגיע גם לטלפון.',
  ];
  const guide = () => { read('איך עובד היום', `<ol style="margin:0;padding-inline-start:22px;display:grid;gap:10px;font-weight:400">${steps().map(s => `<li>${s}</li>`).join('')}</ol>`); };

  const links = () => `<p class="note">${typeof ENGINE.excelVersions === 'function' ? '<button type="button" class="lnk" data-act="versions">גרסאות קודמות של האקסל</button> · ' : ''}<button type="button" class="lnk" data-act="guide">איך עובד היום</button></p>`;

  return { save, three, versions, guide, links, busy: () => making, label: () => making ? MAKING : THREE };
})();
ACT.versions = BOOKS.versions;
ACT.guide = () => { closeMenu(); BOOKS.guide(); };

/* The name of the mover, as in the settings of the app: it is in the greeting. An empty one is not saved. */
EDIT.name = () => {
  form('שם המוביל', `<label>השם שמופיע בברכה<input class="inp" value="${esc(S.settings.name)}" maxlength="200" autocomplete="off" dir="auto" placeholder="לדוגמה: אדם הובלות"></label><div class="hint" role="alert" style="color:var(--dngT)" hidden></div>`, 'שמור', f => {
    const inp = f.querySelector('input'), err = f.querySelector('[role=alert]'), v = inp.value.trim();
    if (!v) { err.textContent = 'הזן את שם המוביל.'; err.hidden = false; inp.focus(); return false; }
    if (v === S.settings.name) return true;
    err.hidden = true;
    saveFrom(f, 'name', v, 'השם נשמר');
    return false;
  });
};
