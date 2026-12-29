'use strict';
/* The sign-in screen, and «שכחתי סיסמה» on the same card: the email, and then the code that came to it with a new password.
   What is right or wrong is said by the engine. It stands outside #app, so that it keeps its real size in a small window too. */
const SIGNIN = (() => {
  const FAILED = 'הפעולה נכשלה. נסה שוב בעוד רגע.';
  let waiting = false, after = null, tick = 0;
  const el = () => $('signin');
  /* the regular site has no such line */
  const KINDS = { test: 'אתר הטסט. הנתונים כאן הם לניסיון.', demo: 'הדגמה. כל הנתונים כאן מומצאים.' };
  /* one step of the card. Nothing that was typed in the step before stays on the page */
  function card(title, lead, fields, button, send, quiet = '') {
    const kind = KINDS[S.env];
    waiting = false; clearInterval(tick);
    el().innerHTML = `<form class="si" novalidate aria-labelledby="si-h">
      <div class="brand"><span class="lg">${ic('truck', 19)}</span><div><b>אדם הובלות</b><small>אתר הניהול</small></div></div>
      ${kind ? `<div class="si-k">${kind}</div>` : ''}
      <h1 id="si-h">${title}</h1><p id="si-d">${lead}</p>
      <div class="si-e" id="si-e" role="alert" hidden></div>
      ${fields}
      <button class="btn pri" id="si-ok">${button}</button>${quiet}</form>`;
    el().hidden = false;
    el().firstElementChild.onsubmit = e => { e.preventDefault(); if (!waiting) send(); };
    if ($('si-s')) $('si-s').onclick = () => {
      const p = $('si-p'), open = p.type === 'password';
      p.type = open ? 'text' : 'password';
      $('si-s').textContent = open ? 'הסתר' : 'הצג';
      $('si-s').setAttribute('aria-pressed', open); $('si-s').setAttribute('aria-label', open ? 'הסתר סיסמה' : 'הצג סיסמה');
      p.focus();
    };
  }
  const mailField = (email, more = '') => `<input class="inp" id="si-m" name="username" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" dir="ltr" value="${esc(email)}"${more}>`;
  const MAIL = '<label for="si-m">אימייל</label>';
  const passField = (label, auto) => `<label for="si-p">${label}</label><div class="si-p"><input class="inp" id="si-p" name="password" type="password" autocomplete="${auto}" dir="ltr"><button type="button" class="lnk" id="si-s" aria-controls="si-p" aria-pressed="false" aria-label="הצג סיסמה">הצג</button></div>`;
  const back = '<button type="button" class="lnk si-q" id="si-b">חזרה להתחברות</button>';
  /* good: something that went well, and not a refusal */
  const tell = (text, good) => { $('si-e').textContent = text; $('si-e').hidden = !text; $('si-e').classList.toggle('good', !!good); };
  const busy = (on, word) => {
    waiting = on;
    const ok = $('si-ok');
    if (on) ok.dataset.was = ok.textContent;
    ok.disabled = on; ok.textContent = on ? word : ok.dataset.was;
    for (const id of ['si-m', 'si-c', 'si-p']) if ($(id) && !$(id).dataset.fixed) $(id).readOnly = on;
    for (const id of ['si-f', 'si-b', 'si-x', 'si-r']) if ($(id)) $(id).disabled = on || !!$(id).dataset.wait;
  };
  /* Null when somebody signed in from another tab meanwhile: then the site opens, whatever the answer was. */
  async function asking(word, ask) {
    tell(''); busy(true, word);
    let r;
    try { r = await ask(); } catch { r = { ok: false }; }
    busy(false);
    if (!r.ok && ENGINE.snapshot().account?.email) { after(); return null; }
    return r;
  }
  const pick = id => { const f = $(id); f.focus(); f.select(); };

  function show(message, email, done) {
    after = done;
    card('כניסה', 'האימייל והסיסמה של האפליקציה.', MAIL + mailField(email) + passField('סיסמה', 'current-password')
      + '<button type="button" class="lnk si-q si-f" id="si-f">שכחתי סיסמה</button>', 'כניסה', send);
    tell(message);
    $('si-f').onclick = () => forgot($('si-m').value.trim());
    $(email ? 'si-p' : 'si-m').focus();
  }
  async function send() {
    const email = $('si-m').value.trim(), password = $('si-p').value;
    if (!email || !password.trim()) { tell('הזן אימייל וסיסמה.'); $(email ? 'si-p' : 'si-m').focus(); return; }
    const r = await asking('מתחבר…', () => ENGINE.signIn(email, password));
    if (!r) return;
    if (r.ok) return after();
    tell(r.message || 'ההתחברות נכשלה. נסה שוב בעוד רגע.');
    pick(r.field === 'email' ? 'si-m' : 'si-p');
  }

  /* ---------- a password that was forgotten ---------- */
  /* What a code opened is given up too. */
  const leave = email => { ENGINE.dropReset(); show('', email, after); };
  function forgot(email) {
    card('שכחתי סיסמה', 'נשלח קוד לאימייל של החשבון, ואיתו תבחר סיסמה חדשה.', MAIL + mailField(email), 'שלח קוד', async () => {
      const to = $('si-m').value.trim(), r = await asking('שולח…', () => ENGINE.sendCode(to));
      if (!r) return;
      if (r.ok) return choose(to, r);
      tell(r.message || FAILED); $('si-m').focus();
    }, back);
    $('si-b').onclick = () => leave($('si-m').value.trim());
    $('si-m').focus();
  }
  function choose(email, sent) {
    card('סיסמה חדשה', esc(sent.message), `${MAIL}<div class="si-p">${mailField(email, ' readonly data-fixed="1"')}<button type="button" class="lnk" id="si-x" aria-label="שינוי האימייל">שינוי</button></div>`
      + '<label for="si-c">קוד מהאימייל</label><input class="inp" id="si-c" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" spellcheck="false" dir="ltr" aria-describedby="si-d">'
      + passField('סיסמה חדשה, 12 תווים לפחות', 'new-password'), 'שמור והתחבר', () => finish(email),
      `<button type="button" class="lnk si-q" id="si-r"></button><small class="si-n">אם הקוד לא מגיע, כדאי לבדוק גם בדואר הזבל.</small>${back}`);
    /* pasted with a space, or with the words around it */
    $('si-c').oninput = e => { if (/\D/.test(e.target.value)) e.target.value = e.target.value.replace(/\D/g, ''); };
    $('si-x').onclick = () => { ENGINE.dropReset(); forgot(email); };
    $('si-b').onclick = () => leave(email);
    $('si-r').onclick = async () => {
      const r = await asking('שולח…', () => ENGINE.sendCode(email));
      if (!r) return;
      if (!r.ok) return tell(r.message || FAILED);
      open();
      $('si-c').value = ''; wait(r.wait); tell('אם יש חשבון עם האימייל הזה, קוד חדש בדרך אליו.', true); $('si-c').focus();
    };
    wait(sent.wait); $('si-c').focus();
  }
  /* Until another code can be asked for. By the clock, so a computer that slept does not wait again. */
  function wait(seconds) {
    const till = Date.now() + seconds * 1000, b = $('si-r');
    const paint = () => {
      const left = Math.ceil((till - Date.now()) / 1000);
      if (left > 0 && left <= seconds) { b.dataset.wait = '1'; b.disabled = true; b.innerHTML = `אפשר לשלוח קוד חדש בעוד <bdi class="si-t">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</bdi>`; return; }
      clearInterval(tick); delete b.dataset.wait; b.disabled = waiting; b.textContent = 'לא הגיע קוד? שלח שוב';
    };
    clearInterval(tick); tick = setInterval(paint, 500); paint();
  }
  /* A code is good for one time. Once it was taken, only the password is left to correct. */
  const open = () => { delete $('si-c').dataset.fixed; $('si-c').readOnly = false; };
  async function finish(email) {
    const r = await asking('שומר…', () => ENGINE.finishReset($('si-c').value, $('si-p').value));
    if (!r) return;
    if (r.ok) return after();
    if (r.changed) { show('', email, after); return tell(r.message, true); }
    tell(r.message || FAILED);
    if (r.accepted) { $('si-c').dataset.fixed = '1'; $('si-c').readOnly = true; } else open();
    if (r.field) pick(r.field === 'code' ? 'si-c' : 'si-p');
  }

  /* the session ended before the last change was saved */
  /* unsure: it was on its way when another window signed out, so its answer says little */
  function unsaved(unsure) {
    const e = $('si-e'), text = unsure ? 'לא ידוע אם השינוי האחרון נשמר. בדוק אותו אחרי ההתחברות.' : 'השינוי האחרון עוד לא נשמר.';
    if (e && !e.textContent.includes(text)) tell(`${e.textContent} ${text}`.trim());
  }
  /* certificates that were not uploaded when the session ended wait in this page for the same person */
  function waits(intake) {
    const e = $('si-e'), text = !S.account?.email && intake?.uploading && intake.text;
    if (e && text && $('si-f') && !e.textContent.includes(text)) tell(`${e.textContent} ${text}`.trim());
  }
  /* neither the password nor the code stays on the page, and what a code opened is over */
  function hide() { clearInterval(tick); el().hidden = true; el().innerHTML = ''; ENGINE.dropReset(); }
  return { show, hide, unsaved, waits, busy: () => waiting };
})();
