'use strict';
/* ---------- הגדרות ---------- */
const PREFS = [['general', 'כללי'], ['route', 'מסלול'], ['msg', 'הודעות'], ['push', 'התראות'], ['account', 'חשבון']];
const LOOKS = [['light', 'בהיר'], ['dark', 'כהה'], ['device', 'לפי המכשיר']];

/* The parts of a message that the app fills in by itself: the app's name for it → [name here, what it is, example].
   The app keeps {window}; whoever edits sees and types Hebrew. The hour is the one part a message needs. */
const FILL = {
  evening: {
    greeting: ['ברכה לפי השעה', 'בוקר טוב, צהריים טובים או ערב טוב', 'ערב טוב'],
    name: ['שם הלקוח', '', 'דנה'],
    when: ['מחר', 'מחר, היום או יום בשבוע, לפי יום האספקה', 'מחר'],
    window: ['שעות ההגעה', 'משעת ההגעה ועד שעתיים אחריה', '09:10 ל-11:10'],
    address: ['כתובת', 'הכתובת של האספקה', 'הרצל 10, רעננה'],
  },
  leaving: {
    greeting: ['ברכה לפי השעה', 'בוקר טוב, צהריים טובים או ערב טוב', 'בוקר טוב'],
    name: ['שם הלקוח', '', 'דנה'],
    window: ['שעת ההגעה', 'השעה המדויקת שהמפה מחשבת', '09:25'],
  },
};
const toHe = (k, text) => String(text ?? '').replace(/\{(\w+)\}/g, (m, n) => Object.hasOwn(FILL[k], n) ? `{${FILL[k][n][0]}}` : m);
const fromHe = (k, text) => text.replace(/\{([^{}]*)\}/g, (m, n) => { const e = Object.entries(FILL[k]).find(([, v]) => v[0] === n.trim()); return e ? `{${e[0]}}` : m; });
/* braces that the app would send to the customer as they are written, or undefined */
const strange = (k, text) => (text.match(/\{[^{}]*\}|[{}]/g) || []).find(m => !Object.hasOwn(FILL[k], m.slice(1, -1)));

/* «התראות»: the words of the page of that name in the app, and the setting behind each of them */
const PUSH = [['pushCompanies', 'גבייה מהחברות', 'ב-1 לחודש, ואז ראשון ורביעי'], ['pushCustomers', 'תשלומים של לקוחות', 'מה שנשאר פתוח אחרי המסירה'], ['pushOpenDay', 'יום שלא נסגר', 'בערב, ושוב למחרת בבוקר'], ['pushEvening', 'הכנה למחר', 'תעודות לאישור והודעות ערב']];
/* What the site can know: which phones are registered, and whether the last one was refused. Never that a phone will show it. */
function pushState(s) {
  const p = s.pushPhones, bad = [];
  if (p?.n === 0) bad.push('אף טלפון לא רשום להתראות, ולכן הן לא יגיעו. מפעילים אותן באפליקציה שבטלפון, ב«הגדרות» ואז «התראות».');
  if (p?.n && p.failed) bad.push('ההתראה האחרונה לא הגיעה לאחד הטלפונים שלך.');
  if (PUSH.every(([k]) => !s[k])) bad.push('הכול כבוי, ולכן לא תגיע אף תזכורת.');
  const told = !p ? 'לא ידוע כרגע אם יש טלפון שרשום להתראות.' : p.n ? `${many(p.n, 'טלפון אחד רשום', 'טלפונים רשומים')} להתראות. טלפון שההתראות כבויות בהגדרות שלו לא יציג אותן.` : '';
  return bad.map(b => `<p class="note" style="margin:0 0 10px;color:var(--dngT)">${b}</p>`).join('') + (told && `<p class="note" style="margin:0 0 10px">${told}</p>`);
}

P.prefs = {
  html() {
    const s = S.settings;
    const row = (t, d, v) => `<div class="prow"><div><b>${t}</b>${d ? `<small>${d}</small>` : ''}</div><span class="val">${v}</span></div>`;
    const edit = (k, of) => `<button type="button" class="btn sm" data-act="setedit" data-k="${k}"${of ? ` aria-label="שינוי: ${of}"` : ''}>שינוי</button>`;
    const sw = (k, label) => `<button type="button" class="sw${s[k] ? '' : ' off'}" data-act="sw" data-k="${k}" role="switch" aria-checked="${!!s[k]}" aria-label="${label}"></button>`;
    const look = `<div class="seg" role="group" aria-label="מראה">${LOOKS.map(([k, l]) => `<button type="button" data-act="look" data-v="${k}" aria-pressed="${k === s.look}">${l}</button>`).join('')}</div>`;
    const wh = S.places[s.warehouse], evening = esc(toHe('evening', s.evening).replace('{שעות ההגעה}', '{שעה} ל-{שעה ועוד שעתיים}'));
    const sec = {
      general: () => row('שם המוביל', 'מופיע בברכה, גם באפליקציה', esc(s.name) + ' ' + edit('name')) + row('מראה', 'בהיר, כהה או לפי המכשיר', look) + row('שפה', '', 'עברית'),
      route: () => row('כתובת הבית', 'נקודת הסיום של כל יום', (s.home ? esc(s.home) : 'לא הוגדרה כתובת בית') + ' ' + edit('home')) + row('מחסן היציאה', 'ברירת המחדל ליום חדש. לכל יום אפשר לבחור מחסן אחר בתכנון.', esc(wh?.name)) + row('זמן בעצירה', 'ברירת המחדל לכל אספקה', s.stopMin + ' דק׳ ' + edit('stopMin')),
      msg: () => row('נוסח הודעת הערב', `«${evening}»`, edit('evening')) + row('נוסח הודעת היציאה', 'עם השעה המדויקת שהמפה מחשבת', edit('leaving')),
      push: () => PUSH.map(([k, t, d]) => row(t, d, sw(k, t))).join('') + row('בוקר', 'השעה של התראות הבוקר', ltr(s.pushMorningHour) + ' ' + edit('pushMorningHour', 'בוקר')) + row('ערב', 'השעה של התראות הערב', ltr(s.pushEveningHour) + ' ' + edit('pushEveningHour', 'ערב')),
      account: () => row('אימייל', '', ltr(S.account?.email)) + (ENGINE.changePassword || S.env === 'demo' ? row('סיסמה', '', '<button type="button" class="btn sm" data-act="password">החלפת סיסמה</button>') : '') + (S.money ? row('סיסמה לסכומים', LOCK.prefText(), LOCK.prefButton()) : ''),
    };
    const hint = { push: 'אותן הגדרות שבאפליקציה, לכל הטלפונים של החשבון. הפעלת ההתראות בטלפון עצמו ושליחת התראת ניסיון נעשות רק באפליקציה.', msg: 'את ההודעות פותחים מתוך העצירה, ושולחים ב-WhatsApp.',
      route: 'כתובת הבית וזמן בעצירה הם אותן הגדרות שבאפליקציה. שינוי כאן נשמר בחשבון, ומגיע גם לטלפון.', account: 'זה אותו חשבון של האפליקציה. סיסמת החשבון תקפה גם בטלפון' + (S.money ? ', והסיסמה לסכומים היא של האתר בלבד.' : '.') }[U.pref] || 'אלה אותן הגדרות שבאפליקציה. שינוי כאן נשמר בחשבון, ומגיע גם לטלפון.';
    return `<div class="page"><div class="ph"><div><div class="meta">נשמרות בחשבון, לא במכשיר</div><h1>הגדרות</h1></div></div>
      <div class="prefs"><div class="pnav">${PREFS.map(([k, l]) => `<button type="button" data-act="pref" data-v="${k}" aria-pressed="${k === U.pref}">${l}</button>`).join('')}</div>
        <div>${U.pref === 'push' ? pushState(s) : ''}<div class="frame">${(sec[U.pref] || sec.general)()}</div><p class="note">${hint}</p>${PREFS.some(([k]) => k !== 'general' && k === U.pref) ? '' : BOOKS.links()}</div></div></div>`;
  },
};
ACT.pref = b => { U.pref = b.dataset.v; render(); };

const setTo = (key, value, text, more) => act('setSetting', { key, value, ...more }, text);
/* a control that shows its own state: held while the change is on its way, and as it was when it was refused */
async function flip(b, key, value) { b.disabled = true; await setTo(key, value); b.disabled = false; }
ACT.look = b => { if (b.dataset.v !== S.settings.look) flip(b, 'look', b.dataset.v); };
ACT.sw = b => flip(b, b.dataset.k, !S.settings[b.dataset.k]);
ACT.setedit = b => EDIT[b.dataset.k]();

/* Saves from an open window. It closes only when the change was saved, so what was typed is not lost. */
async function saveFrom(f, key, value, text, more) {
  const ok = f.querySelector('.pri');
  ok.disabled = true;
  const free = holdForm(f), r = await setTo(key, value, text, more);
  ok.disabled = false; free();
  if (r.ok && isUp(f)) closeModal();
  return r;
}

const EDIT = {
  home() {
    const had = S.settings.home || '', lost = !!had && S.places.home?.lon == null && LOCATE.on();
    form('כתובת הבית', `<div class="hint">המסלול מסתיים בבית, ואפשר גם לצאת ממנו. כדי להסיר את הכתובת, מחק אותה ושמור.</div>
      <label>רחוב, מספר ועיר<input class="inp" value="${esc(had)}"${SUGGEST.attrs('full')} placeholder="למשל: אחוזה 100, רעננה"></label>`, 'שמור', f => {
      const v = f.querySelector('input').value.trim();
      if (v === had && !lost) return true;
      if (!v) {
        ask('להסיר את כתובת הבית?', 'המסלולים יסתיימו בעצירה האחרונה ולא בבית.', [['הסר', '', () => setTo('home', '', 'כתובת הבית הוסרה')], ['ביטול', '', null]]);
        return false;
      }
      return at.place('שמור').then(async spot => {
        if (!spot) return false;
        /* the same address, and still not found: nothing to save */
        if (v === had && spot.lat == null) return true;
        const r = await saveFrom(f, 'home', v, 'כתובת הבית נשמרה', spot.lat == null ? {} : spot), home = S.places.home;
        if (r.ok && home && home.lon == null) told(r, GOOGLE.without() ? 'הכתובת נשמרה. המיקום שלה נמצא לבד כשפותחים את האפליקציה בטלפון.' : 'הכתובת נשמרה, אבל לא אותרה במפה, אז השעות שתלויות בה לא ידועות. בדוק רחוב, מספר ועיר.');
        return false;
      });
    });
    const inp = $('modal').querySelector('input'), at = LOCATE.watch([inp], () => inp.value.trim(), lost ? '' : had);
  },
  stopMin() {
    form('זמן בעצירה', `<label>כמה דקות בכל אספקה?<input class="inp" type="number" min="5" max="180" value="${S.settings.stopMin}" style="width:110px"><span class="hint" role="status">בין 5 ל-180 דקות. אפשר לשנות גם לכל עצירה בנפרד.</span></label>`, 'שמור', f => {
      const inp = f.querySelector('input'), v = inp.valueAsNumber;
      if (!Number.isInteger(v) || v < 5 || v > 180) {
        const hint = f.querySelector('[role=status]');
        hint.textContent = 'צריך מספר שלם של דקות, בין 5 ל-180.'; hint.style.color = 'var(--dngT)';
        inp.focus(); inp.select();
        return false;
      }
      if (v === S.settings.stopMin) return true;
      saveFrom(f, 'stopMin', v, `זמן בעצירה: ${v} דקות`);
      return false;
    });
    const f = $('modal').firstElementChild, hint = f.querySelector('[role=status]'), range = hint.textContent;
    f.noValidate = true; // the browser would refuse in its own language
    f.querySelector('input').oninput = () => { hint.textContent = range; hint.style.color = ''; }; // the refusal was of what stood there before
  },
  pushMorningHour: () => pushHour('pushMorningHour', 'שעת התראות הבוקר'),
  pushEveningHour: () => pushHour('pushEveningHour', 'שעת התראות הערב'),
  evening: () => wording('evening', 'נוסח הודעת הערב'),
  leaving: () => wording('leaving', 'נוסח הודעת היציאה'),
};

/* The hours that the app offers. One that is kept and is not among them is still shown as it is. */
function pushHour(k, title) {
  const had = S.settings[k], hours = S.settings.pushHours[k];
  form(title, `<label>באיזו שעה?<select class="inp" style="width:110px">${(hours.includes(had) ? hours : [had, ...hours]).map(h => `<option${h === had ? ' selected' : ''}>${esc(h)}</option>`).join('')}</select>
    <span class="hint">לכל הטלפונים של החשבון, לפי שעון ישראל.</span></label>`, 'שמור', f => {
    const v = f.querySelector('select').value;
    if (v === had) return true;
    saveFrom(f, k, v, `${title}: ${v}`);
    return false;
  });
}

/* the text that was there before, until it is saved */
async function wordBack(k, text) {
  const r = await setTo(k, text, 'הנוסח הקודם חזר');
  if (!r.ok && r.message) say(r.message, againB(() => wordBack(k, text)));
}

/* The editor of a message. typed: what to go on from, after «חזור לעריכה» */
function wording(k, title, typed) {
  const fill = FILL[k], had = S.settings[k], hour = `{${fill.window[0]}}`;
  form(title, `<label>הנוסח<textarea class="inp" rows="4" dir="rtl"${typed == null ? '' : ` data-was="${esc(toHe(k, had))}"`}>${esc(typed ?? toHe(k, had))}</textarea></label>
    <div class="hint" role="alert" style="color:var(--dngT)" hidden></div>
    <div class="fl">מה שבסוגריים מתמלא לבד, לכל לקוח לפי הפרטים שלו. לחיצה מוסיפה לנוסח:
      ${Object.entries(fill).map(([n, [name, what]]) => `<div class="hint" style="display:flex;align-items:center;gap:8px"><button type="button" class="btn sm" data-ins="${n}">{${name}}</button>${what}</div>`).join('')}</div>
    <div class="fl">כך זה ייראה ללקוח<div class="msg" style="font-weight:400;white-space:pre-wrap"></div></div>
    <div><button type="button" class="lnk" data-def="1">חזרה לנוסח הרגיל</button></div>`, 'שמור', f => {
    const text = fromHe(k, box.value.trim());
    if (text === had) return true;
    if (!check()) return false;
    // as in the app: a message without the hour is possible, and only after a question
    if (text && !text.includes('{window}')) {
      const v = box.value;
      ask('ההודעה בלי שעת ההגעה', `אין בנוסח ${hour}, אז הלקוח יקבל הודעה בלי שעת ההגעה. לשמור כך?`,
        [['שמור בכל זאת', '', async () => { if (!(await setTo(k, text, 'הנוסח נשמר')).ok && phase === 'ok' && $('modal').hidden) wording(k, title, v); }], ['חזור לעריכה', '', () => wording(k, title, v)]]);
      return false;
    }
    saveFrom(f, k, text, 'הנוסח נשמר');
    return false;
  });
  const f = $('modal').firstElementChild, box = f.querySelector('textarea'), err = f.querySelector('[role=alert]'), show = f.querySelector('.msg');
  const check = () => {
    const bad = strange(k, fromHe(k, box.value));
    err.hidden = !bad;
    if (bad) err.textContent = `«${bad}» לא מוכר, והלקוח יקבל אותו כמו שהוא. אפשר להשתמש רק ב: ${Object.values(fill).map(v => `{${v[0]}}`).join(', ')}`;
    return !bad;
  };
  const example = () => { show.textContent = fromHe(k, box.value.trim()).replace(/\{(\w+)\}/g, (m, n) => fill[n]?.[2] ?? m); if (!err.hidden) check(); };
  box.oninput = example;
  f.addEventListener('click', e => {
    const b = e.target.closest('[data-ins]');
    if (b) { box.setRangeText(`{${fill[b.dataset.ins][0]}}`, box.selectionStart, box.selectionEnd, 'end'); box.focus(); example(); }
    // an empty text is the app's own way to ask for its usual wording
    else if (e.target.closest('[data-def]')) saveFrom(f, k, '').then(r => { if (r.ok) say('הנוסח חזר לנוסח הרגיל', S.settings[k] === had ? undefined : { label: 'בטל', run: () => wordBack(k, had) }); });
  });
  box.setSelectionRange(box.value.length, box.value.length);
  example();
}

/* The app's rules for a password: 12 characters at least, without the spaces around it. */
ACT.password = () => {
  if (!ENGINE.changePassword) return say('בהדגמה אין סיסמה. באתר שמחובר לחשבון מחליפים אותה כאן.');
  form('החלפת סיסמה', `<div class="hint">הדפדפן הזה יישאר מחובר. מכשירים אחרים שמחוברים לחשבון יתנתקו תוך שעה.</div>
    ${[['סיסמה נוכחית', 'current-password'], ['סיסמה חדשה', 'new-password'], ['הסיסמה החדשה, שוב', 'new-password']].map(([l, a]) =>
      `<label>${l}<input class="inp" type="password" dir="ltr" style="text-align:right" autocomplete="${a}"></label>`).join('')}
    <div class="hint" role="alert" style="color:var(--dngT)" hidden></div>`, 'שמור סיסמה', f => {
    const [cur, next, again] = [...f.querySelectorAll('input')], err = f.querySelector('[role=alert]'), ok = f.querySelector('.pri');
    const bad = (text, at) => { err.textContent = text; err.hidden = false; at?.focus(); return false; };
    if (ok.disabled) return false;
    if (!cur.value) return bad('הזן את הסיסמה הנוכחית.', cur);
    if (next.value.trim().length < 12) return bad('הסיסמה צריכה להיות באורך 12 תווים לפחות.', next);
    if (next.value.trim() !== again.value.trim()) return bad('שתי הסיסמאות החדשות לא זהות.', again);
    err.hidden = true; ok.disabled = true; ok.textContent = 'שומר…';
    const by = person, free = holdForm(f);
    ENGINE.changePassword(cur.value, next.value.trim()).catch(() => ({ ok: false })).then(r => {
      ok.disabled = false; ok.textContent = 'שמור סיסמה'; free();
      if (person !== by || phase === 'in') return; /* somebody else sits here now */
      const open = isUp(f), text = r.message || 'הפעולה נכשלה. נסה שוב בעוד רגע.';
      if (!r.ok) return open ? bad(text) : say(text);
      if (open) closeModal();
      say('הסיסמה הוחלפה.');
    });
    return false;
  });
  const f = $('modal').firstElementChild;
  f.oninput = () => { f.querySelector('[role=alert]').hidden = true; };
};
