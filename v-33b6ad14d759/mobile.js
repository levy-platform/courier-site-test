'use strict';
/* The site on a phone: the same screens and the same commands, laid out for a hand (mobile.css). This file only knows
   whether the window is one of a phone, what part of it the keyboard leaves free, and the bar at the bottom.
   The question is the one of the link to mobile.css in index.html: the two go together. */

const PHONE = matchMedia('screen and (max-width:759px),screen and (max-width:1000px) and (max-height:500px) and (pointer:coarse)');

/* What only the app does is «בטלפון» to someone at a computer. To someone who holds the phone it is «באפליקציה». */
const inApp = () => PHONE.matches ? 'באפליקציה' : 'בטלפון';

const MOBILE = (() => {
  /* what has a place of its own in the bar. The rest is in «עוד». */
  const BAR = ['home', 'calendar', 'day', 'tables'];
  const rest = () => NAV.filter(x => x && !BAR.includes(x[0]));

  /* The part of the window above the keyboard. The page is not made smaller by a phone's keyboard, so a window at the
     bottom would stay under it. While the person enlarges the page with two fingers nothing moves. */
  function free() {
    const v = window.visualViewport;
    return v && Math.abs(v.scale - 1) < .02 ? { top: Math.max(0, v.offsetTop), height: v.height } : { top: 0, height: innerHeight };
  }
  function fit(app) {
    const { top, height } = free();
    const root = document.documentElement, at = document.activeElement;
    app.style.top = top + 'px'; app.style.height = height + 'px'; app.style.width = app.style.transform = '';
    /* the sign-in screen stands outside #app, and follows them too */
    root.style.setProperty('--vh', height + 'px'); root.style.setProperty('--vt', top + 'px');
    const typing = !!at?.matches?.('input,textarea,[contenteditable]') && innerHeight - height > 120, rose = typing && !root.classList.contains('kb');
    root.classList.toggle('kb', typing);
    /* the field that is typed in may have gone under the keyboard or under the pinned buttons */
    if (rose) requestAnimationFrame(() => { if (at.isConnected && !at.closest('.srch')) at.scrollIntoView({ block: 'nearest' }); });
  }

  const bar = cur => `<nav class="nav">${NAV.filter(x => x && BAR.includes(x[0])).map(x => `<a href="#${x[0]}"${x[0] === cur ? ' aria-current="page"' : ''}>${ic(x[1], 23)}<span>${x[2]}</span></a>`).join('')}
    <button type="button" data-act="more" aria-haspopup="menu"${BAR.includes(cur) ? '' : ' aria-current="page"'}>${ic('lines', 23)}<span>עוד</span>${dueCount() ? `<span class="cnt" aria-label="${dueCount()} לגבייה">${dueCount()}</span>` : ''}</button></nav>`;
  IC.lines = '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>';
  ACT.more = b => {
    const cur = $('side').dataset.at;
    menu(rest().map(x => `<button type="button" class="mi" data-act="moreto" data-v="${x[0]}"${x[0] === cur ? ' aria-current="page"' : ''}>${ic(x[1], 20)}${x[2]}${x[0] === 'collect' && dueCount() ? `<small class="cnt">${dueCount()}</small>` : ''}</button>`).join('')
      + `<hr><button type="button" class="mi" data-act="signout">${ic('out', 20)}יציאה מהחשבון</button><div class="ph2">מחובר: ${ltr(S.account?.email ?? '')}</div>`, b);
  };
  ACT.moreto = b => { const to = b.dataset.v; closeMenu(); go(to); };

  addEventListener('DOMContentLoaded', () => {
    if (!$('top')) return;   /* inside another site's page there is nothing (main.js) */
    new MutationObserver(dress).observe($('top'), { childList: true });
    dress();
  });
  /* main.js closes the menu when the finger comes down, and the click that follows would fall on what is under the shade */
  let onShade = false;
  addEventListener('pointerdown', e => { onShade = e.target.id === 'shade'; }, true);
  addEventListener('click', e => { if (onShade && e.detail) { onShade = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  /* What only a phone's page has: the darker part under a menu, and the button that ends the search, which covers the bar
     while it is used. A press beside the search ends it too. */
  function dress() {
    const s = $('top')?.querySelector('.srch'), x = $('qx');
    if (!PHONE.matches) { x?.remove(); $('shade')?.remove(); return; }
    if (!$('shade')) $('pop').insertAdjacentHTML('beforebegin', '<div id="shade"></div>');
    if (s && !x) s.insertAdjacentHTML('beforeend', `<button type="button" class="ib" id="qx" aria-label="סגור את החיפוש">${ic('x', 20)}</button>`);
  }
  PHONE.addEventListener('change', dress);
  addEventListener('click', e => {
    if (!PHONE.matches || !(e.target.closest?.('#qx') || e.target.matches?.('.srch'))) return;
    e.stopPropagation(); SEARCH.close(true); document.activeElement.blur();
  }, true);

  /* The assistant covers the screen, so what it leads to is seen only when it goes. The talk stays. */
  document.addEventListener('click', e => { if (PHONE.matches && e.target.closest?.('#ai .ai-src [data-act]')) setTimeout(() => AI.toggle(false)); });
  addEventListener('hashchange', () => { if (PHONE.matches && U.ai.open) AI.toggle(false); });

  /* The phone's own back closes what lies on the screen before it leaves the screen: a window, a menu, the assistant, a stop, the
     large map. Each is one step of the browser's history while it is open, and the address stays. Certificates have a step of
     their own (certs.js). */
  const LAYERS = [
    [() => !!document.querySelector('.dayp.big'), () => $('bigmap').click()],
    [() => route() === 'day' && !!document.querySelector('[data-act=stopback]'), () => ACT.stopback()],
    [() => !$('ai').hidden, () => AI.toggle(false)],
    [() => !$('pop').hidden, () => closeMenu()],
    [() => !$('modal').hidden, () => $('modal').click()],
  ];
  const upNow = () => LAYERS.filter(([up]) => up()), depth = () => history.state?.layer ?? 0;
  let stepping = false;
  function steps() {
    if (stepping || !PHONE.matches || phase !== 'ok' || route() === 'certs') return;
    const n = upNow().length;
    if (n < depth()) { stepping = true; history.go(n - depth()); setTimeout(() => { stepping = false; }, 300); }
    else for (let d = depth(); d < n; d++) history.pushState({ layer: d + 1 }, '');
  }
  addEventListener('popstate', () => {
    if (stepping) { stepping = false; return; }
    if (!PHONE.matches || phase !== 'ok' || route() === 'certs' || location.hash !== shownAt) return;
    const up = upNow();
    if (up.length > depth()) up.at(-1)[1]();
    setTimeout(steps, 50);   /* a window with something typed asks first, and is still there */
  });
  const soonSteps = () => setTimeout(steps);
  document.addEventListener('click', soonSteps);
  addEventListener('hashchange', soonSteps);
  addEventListener('DOMContentLoaded', () => { for (const id of ['modal', 'pop', 'ai']) if ($(id)) new MutationObserver(soonSteps).observe($(id), { attributes: true, attributeFilter: ['hidden'] }); });

  const again = () => window.fit?.();
  window.visualViewport?.addEventListener('resize', again);
  window.visualViewport?.addEventListener('scroll', again);
  return { fit, bar };
})();
