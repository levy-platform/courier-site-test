'use strict';
/* Light, dark or by the device. It runs before the page is drawn, so that who chose dark does not get a white page at first or at
   the sign-in. The browser keeps this one word, and nothing of the account. */
const LOOK = {
  kept() { try { const k = localStorage.getItem('look'); return ['light', 'dark', 'device'].includes(k) ? k : 'light'; } catch { return 'light'; } },
  now: '',
  keep(look) { LOOK.now = look; try { if (LOOK.kept() !== look) localStorage.setItem('look', look); } catch { /* a browser that keeps nothing */ } },
  paint() {
    const look = LOOK.now || LOOK.kept();
    document.documentElement.dataset.look = look === 'dark' || (look === 'device' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  },
};
LOOK.paint();
