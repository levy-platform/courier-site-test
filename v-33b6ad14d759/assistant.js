'use strict';
/* The assistant drawer. A question goes to the server function `site-assistant`, where a model picks tools from a
   closed list and words the answer. The tools run here, on the figures of the site (assistant-tools.js). The rows
   under an answer are drawn from the tool's own result, never from what the model wrote. */

const AI = (() => {
  const FRESH = () => ({ talk: [], results: new Map(), n: 0 });
  const MAX_STEPS = 8, WAIT_MS = 130000;
  /* the conversation as the server sees it. It is only added to: the API refuses a history that was edited. */
  let mem = FRESH(), run = null, left = null, kept = '', away = null;
  let gone = null;   /* the conversation that «שיחה חדשה» took away. «בטל» brings it back, until the next question. */
  const OFF = window.SITE_CONFIG?.assistant === false;   /* a site that was built without it: build_site.sh */
  const inDemo = () => S.env === 'demo';   /* no model there: assistant-demo.js answers */

  const chips = () => {
    const m = mname(monOf(TODAY)), next = planDays().find(d => d >= TODAY);
    return ['מי עוד לא שילם?', `כמה מגיע מפנטהאוז על ${m}?`, 'למי צריך לשלוח חשבונית?', 'איזה יום היה הכי חזק?', ...(next ? [`מה מתוכנן ל-${dshort(next)}?`] : []), 'באילו ערים עבדתי הכי הרבה?'];
  };

  class Stop extends Error { constructor(text, code) { super(text); this.code = code; } }

  async function post(messages, signal, who) {
    const s = await ENGINE.session?.();
    if (!s) throw new Stop('העוזר עובד אחרי כניסה לחשבון.', 'unauthorized');
    if (s.ok === false) throw new Stop(s.message, 'network');
    /* another window went to another account: this talk is not theirs */
    if (s.email !== who) throw new Stop('העוזר עובד אחרי כניסה לחשבון.', 'unauthorized');
    let res;
    try {
      res = await fetch(s.url + '/functions/v1/site-assistant', {
        method: 'POST', signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT_MS)]),
        headers: { 'Content-Type': 'application/json', apikey: s.key, Authorization: 'Bearer ' + s.token },
        body: JSON.stringify({ messages }),
      });
    } catch (e) {
      if (signal.aborted) throw e;
      throw new Stop('אין חיבור לעוזר. אפשר לנסות שוב.', 'network');
    }
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) throw new Stop(body?.errorHe || 'העוזר לא ענה. אפשר לנסות שוב.', body?.error);
    return body;
  }

  /* one question, until there is an answer. The conversation is kept only when it ended well. */
  async function solve(q, from, signal) {
    const talk = [...from.talk, { role: 'user', content: [{ type: 'text', text: `היום ${dshort(TODAY)}.${dayY(TODAY)}` }, { type: 'text', text: q }] }];
    const results = new Map(from.results), who = person;
    let n = from.n;
    for (let step = 0; step < MAX_STEPS; step++) {
      const r = await post(talk, signal, who);
      left = r.left;
      talk.push(...r.append);
      if (r.answer) {
        if (typeof r.answer.text !== 'string' || !r.answer.text.trim()) throw new Stop('העוזר לא ענה. אפשר לנסות שוב.', 'model');
        const list = results.get(r.answer.list), source = results.get(r.answer.source);
        return { mem: { talk, results, n }, a: { text: r.answer.text, rows: list?.rows ?? [], source: source?.source ?? '', link: source?.link ?? null } };
      }
      const known = talk.flatMap(m => m.role === 'user' ? m.content : []).filter(b => b.type === 'tool_result').map(b => b.content);
      const done = await Promise.all(r.calls.map(c => AssistantTools.run(c.name, c.input, 'r' + (++n), known)));
      talk.push({ role: 'user', content: done.map((d, i) => ({ type: 'tool_result', tool_use_id: r.calls[i].id, content: d.content, ...(d.error ? { is_error: true } : {}) })) });
      for (const d of done) if (d.shown) results.set(d.shown.id, d.shown);
    }
    throw new Stop('השאלה דורשת יותר מדי חיפושים. אפשר לשאול על דבר אחד בכל פעם.', 'steps');
  }

  async function answer(m) {
    const mine = run = new AbortController();
    try {
      let out;
      try { out = inDemo() && !await ENGINE.session?.() ? { mem, a: await demoAnswer(m.q) } : await solve(m.q, mem, mine.signal); }
      catch (e) {
        /* a conversation that got too long, or that the server no longer takes, starts again from this question */
        if (!mem.talk.length || !['too_long', 'bad_request'].includes(e.code)) throw e;
        mem = FRESH();
        out = await solve(m.q, mem, mine.signal);
      }
      if (run !== mine) return;
      mem = out.mem; m.a = out.a;
    } catch (e) {
      if (run !== mine) return;
      if (!(e instanceof Stop)) console.error('assistant', e);
      m.a = { error: e instanceof Stop ? e.message : 'משהו השתבש. אפשר לנסות שוב.', again: !['daily_cap', 'month_cap', 'unauthorized', 'not_configured'].includes(e.code) };
    }
    run = null;
    paint();
  }

  /* a long value, such as the reason of a failure, goes down a line instead of out of the drawer */
  const li = r => `<li><span>${esc(r.label)}</span><span${r.value.length > 24 ? ' style="white-space:normal;overflow-wrap:anywhere"' : ''}>${esc(r.value)}</span></li>`;
  /* the model writes plain text; only **bold** and blank lines mean something */
  const words = s => {
    const [first, ...rest] = esc(s.trim()).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replaceAll('**', '').split(/\n{2,}/).map(p => p.replaceAll('\n', '<br>'));
    return first + rest.map(p => `<p>${p}</p>`).join('');
  };
  function answerHtml(m, i) {
    const a = m.a;
    if (!a) return '<div class="ai-dots" role="img" aria-label="מחפש תשובה"><i></i><i></i><i></i></div>';
    if (a.error) return `${esc(a.error)}${a.again && i === U.ai.msgs.length - 1 ? ' <button type="button" class="lnk" id="ai-again">נסה שוב</button>' : ''}`;
    return words(a.text) + (a.rows.length ? `<ul>${a.rows.map(li).join('')}</ul>` : '')
      + (a.source ? `<div class="ai-src">${ic('table', 15)}<span>${esc(a.source)}</span>${a.link ? `<button type="button" class="lnk" ${a.link[1]}>${esc(a.link[0])}</button>` : ''}</div>` : '');
  }

  function paint(focus) {
    if (away && !LOCK.on()) { U.ai.msgs = [...away, ...U.ai.msgs]; away = null; }
    const el = $('ai'), on = U.ai.open && phase !== 'in' && !OFF;
    el.hidden = !on;
    $('app').classList.toggle('ai-open', on);
    if (!on) { el.innerHTML = ''; return; }
    /* locked: the conversation is full of sums, and waits outside the page until they are opened */
    if (LOCK.on()) {
      el.dataset.sig = '';
      el.innerHTML = `<div class="ai-h"><b>${ic('spark', 18)}עוזר</b><span class="grow"></span><button type="button" class="ib" data-act="ai" aria-label="סגור את העוזר">${ic('x', 18)}</button></div>${LOCK.panel('העוזר עונה מהסכומים, ולכן הוא עובד רק אחרי הסיסמה.' + (away?.length ? ' השיחה תחזור אחרי הפתיחה.' : ''))}`;
      if (focus) el.querySelector('.pri').focus();
      return;
    }
    /* a question from before the page was loaded again has nobody working on it */
    if (!run) for (const m of U.ai.msgs) m.a ??= { error: 'השאלה נקטעה.', again: true };
    /* the site paints again while a person types here */
    const old = $('ai-q'), draft = old?.value ?? kept, at = old && document.activeElement === old ? [old.selectionStart, old.selectionEnd] : null;
    const inside = el.contains(document.activeElement);
    const scroll = $('ai-b')?.scrollTop, sig = U.ai.msgs.map(m => m.a ? 1 : 0).join('');
    const moved = sig !== el.dataset.sig;
    el.dataset.sig = sig;
    const msgs = U.ai.msgs.map((m, i) => `<div class="ai-q">${esc(m.q)}</div><div class="ai-a">${answerHtml(m, i)}</div>`).join('');
    const sug = chips().filter(q => !U.ai.msgs.some(m => m.q === q)).slice(0, 4);
    el.innerHTML = `<div class="ai-h"><b>${ic('spark', 18)}עוזר</b>${inDemo() ? '<span class="chip">הדגמה</span>' : ''}<span class="grow"></span>
        ${U.ai.msgs.length ? '<button type="button" class="lnk" data-act="aiclear">שיחה חדשה</button>' : ''}
        <button type="button" class="ib" data-act="ai" aria-label="סגור את העוזר">${ic('x', 18)}</button></div>
      <div class="ai-b" id="ai-b" aria-live="polite">${gone ? '<p class="ai-un">השיחה נמחקה. <button type="button" class="lnk" data-act="aiback">בטל</button></p>' : ''}${msgs || `<div class="ai-in"><p>שואלים בעברית רגילה, ומקבלים תשובה מהנתונים של האפליקציה והאתר.</p>
        <p>כל מספר בתשובה מגיע מהשורות שבטבלאות, ולידו קישור לשורות עצמן.</p></div>`}</div>
      <div class="ai-s">${sug.map(q => `<button type="button" data-act="aisug"${run ? ' disabled' : ''}>${esc(q)}</button>`).join('')}</div>
      <form class="ai-f" id="ai-f"><input class="inp" id="ai-q" maxlength="300" placeholder="שאלה על הנתונים" aria-label="שאלה לעוזר" autocomplete="off" dir="auto"><button class="btn pri" aria-label="שלח"${run ? ' disabled' : ''}>${ic('send', 16, 'flip')}</button></form>
      <p class="ai-n">העוזר רק קורא נתונים: הוא לא משנה אותם ולא שולח הודעות.${inDemo() ? ' בהדגמה התשובות מחושבות בלי מודל אמיתי.' : ''}${left !== null && left <= 10 ? ` נשארו להיום: ${left}.` : ''}</p>`;
    const q = $('ai-q'), b = $('ai-b');
    q.value = draft; kept = '';
    $('ai-f').onsubmit = e => { e.preventDefault(); if (!run) { const text = q.value; q.value = ''; ask(text); } };
    const again = $('ai-again');
    if (again) again.onclick = () => { const m = U.ai.msgs.pop(); ask(m.q); };
    b.scrollTop = moved || scroll === undefined ? b.scrollHeight : scroll;
    /* on a phone the field brings up the keyboard over the answer, so it is focused only when it was before */
    if (PHONE.matches ? at : focus || inside) q.focus();
    else if (focus || inside) el.querySelector('[data-act=ai]').focus({ preventScroll: true });
    if (at) q.setSelectionRange(...at);
  }
  function ask(q) {
    q = String(q || '').trim();
    if (!q || run || OFF) return;
    if (LOCK.on()) return LOCK.ask(() => ask(q));
    gone = null;
    const m = { q: [...q].slice(0, 300).join(''), a: null };
    U.ai.msgs.push(m);
    U.ai.open = true;
    answer(m);
    paint(true);
  }
  function clear() {
    if (U.ai.msgs.length) gone = { msgs: U.ai.msgs, mem };
    run?.abort(); run = null; away = null; mem = FRESH(); U.ai.msgs = []; paint(true);
  }
  function back() {
    if (!gone || LOCK.on()) return;
    mem = gone.mem; U.ai.msgs = gone.msgs; gone = null; paint(true);
  }
  return {
    OFF, paint, ask, clear, back,
    /* another person: also how many questions are left is not theirs */
    forget() { left = null; kept = ''; U.ai.msgs = []; gone = null; clear(); },
    /* the sums were locked: a question that waits for its answer is cut, and what is being typed is kept.
       The conversation waits here, and not in U, which everything on the page can read. */
    hold() { run?.abort(); run = null; kept = $('ai-q')?.value ?? kept; away = [...away ?? [], ...U.ai.msgs]; U.ai.msgs = []; },
    toggle(on) { if (OFF) return; U.ai.open = on ?? !U.ai.open; paint(U.ai.open); },
  };
})();
