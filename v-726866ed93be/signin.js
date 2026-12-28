'use strict';
/* The sign-in screen. It stands outside #app, so that it keeps its real size in a small window too. */
const SIGNIN = (() => {
  let waiting = false, after = null;
  const el = () => $('signin');
  /* the regular site has no such line */
  const KINDS = { test: 'אתר הטסט. הנתונים כאן הם לניסיון.', demo: 'הדגמה. כל הנתונים כאן מומצאים.' };
  function show(message, email, done) {
    const kind = KINDS[S.env];
    after = done; waiting = false;
    el().innerHTML = `<form class="si" novalidate aria-labelledby="si-h">
      <div class="brand"><span class="lg">${ic('truck', 19)}</span><div><b>אדם הובלות</b><small>אתר הניהול</small></div></div>
      ${kind ? `<div class="si-k">${kind}</div>` : ''}
      <h1 id="si-h">כניסה</h1><p>האימייל והסיסמה של האפליקציה.</p>
      <div class="si-e" id="si-e" role="alert" ${message ? '' : 'hidden'}>${esc(message)}</div>
      <label for="si-m">אימייל</label><input class="inp" id="si-m" name="username" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" dir="ltr" value="${esc(email)}">
      <label for="si-p">סיסמה</label><div class="si-p"><input class="inp" id="si-p" name="password" type="password" autocomplete="current-password" dir="ltr"><button type="button" class="lnk" id="si-s" aria-controls="si-p" aria-pressed="false" aria-label="הצג סיסמה">הצג</button></div>
      <button class="btn pri" id="si-ok">כניסה</button></form>`;
    el().hidden = false;
    el().firstElementChild.onsubmit = e => { e.preventDefault(); send(); };
    $('si-s').onclick = () => {
      const p = $('si-p'), open = p.type === 'password';
      p.type = open ? 'text' : 'password';
      $('si-s').textContent = open ? 'הסתר' : 'הצג';
      $('si-s').setAttribute('aria-pressed', open); $('si-s').setAttribute('aria-label', open ? 'הסתר סיסמה' : 'הצג סיסמה');
      p.focus();
    };
    $(email ? 'si-p' : 'si-m').focus();
  }
  const tell = text => { $('si-e').textContent = text; $('si-e').hidden = !text; };
  const busy = on => {
    waiting = on;
    $('si-ok').disabled = on; $('si-ok').textContent = on ? 'מתחבר…' : 'כניסה';
    $('si-m').readOnly = $('si-p').readOnly = on;
  };
  async function send() {
    if (waiting) return;
    const email = $('si-m').value.trim(), password = $('si-p').value;
    if (!email || !password.trim()) { tell('הזן אימייל וסיסמה.'); $(email ? 'si-p' : 'si-m').focus(); return; }
    tell(''); busy(true);
    let r;
    try { r = await ENGINE.signIn(email, password); } catch (e) { console.error(e); r = { ok: false }; }
    busy(false);
    if (r.ok) return after();
    tell(r.message || 'ההתחברות נכשלה. נסה שוב בעוד רגע.');
    $('si-p').focus(); $('si-p').select();
  }
  /* the session ended before the last change was saved */
  /* unsure: it was on its way when another window signed out, so its answer says little */
  function unsaved(unsure) {
    const e = $('si-e'), text = unsure ? 'לא ידוע אם השינוי האחרון נשמר. בדוק אותו אחרי ההתחברות.' : 'השינוי האחרון עוד לא נשמר.';
    if (e && !e.textContent.includes(text)) tell(`${e.textContent} ${text}`.trim());
  }
  /* the password does not stay on the page */
  function hide() { el().hidden = true; el().innerHTML = ''; }
  return { show, hide, unsaved, busy: () => waiting };
})();
