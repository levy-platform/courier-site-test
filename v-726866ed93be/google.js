'use strict';
/* Loads Google Maps once, and only when the site was built with a key of its own.
   The phone's key never comes here: a browser shows a page's key to everyone. */
const GOOGLE = (() => {
  let loading = null, failed = false;
  const fails = [];
  const key = () => (window.SITE_CONFIG && window.SITE_CONFIG.mapsKey) || '';
  const fail = () => { if (!failed) { failed = true; for (const f of fails) f(); } };
  /* Resolves with google.maps, or with null when there is no key or Google refused it. */
  function load() {
    if (!key() || failed) return Promise.resolve(null);
    return loading ||= new Promise(done => {
      const end = ok => { clearTimeout(clock); if (!ok) fail(); done(ok && !failed ? window.google.maps : null); };
      const clock = setTimeout(() => end(false), 15000);
      /* Google calls this one by its name, also long after the map was drawn */
      window.gm_authFailure = () => end(false);
      window.siteMapsReady = () => end(true);
      const tag = document.createElement('script');
      tag.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({
        key: key(), v: 'weekly', loading: 'async', libraries: 'routes', language: 'he', region: 'IL', callback: 'siteMapsReady',
      });
      tag.async = true;
      tag.onerror = () => end(false);
      document.head.append(tag);
    });
  }
  return { load, hasKey: () => !!key(), failed: () => failed, onFail(f) { fails.push(f); } };
})();
