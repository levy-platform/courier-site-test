'use strict';
/* The pictures of the certificates, made in the browser for the engine (ENGINE.useCanvas): a page of a PDF, or a photo,
   as a JPEG of at most 1800 px on white. What becomes a JPEG and what goes as it is, the engine decides (IntakePreparer).
   pdf.js (vendor/pdfjs) is read only when the first PDF comes. It runs in a worker of its own, which goes with its PDF. */
(() => {
  const LONG = 1800, QUALITY = .8, HERE = new URL('vendor/pdfjs/', document.currentScript.src).href;

  /* One canvas at a time, and it gives its memory back at once: Safari keeps it until then. */
  async function jpegOf(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    try {
      const g = c.getContext('2d', { alpha: false });
      if (!g) throw new Error('no canvas');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high';
      await draw(c, g);
      const blob = await new Promise(ok => { c.toBlob(ok, 'image/jpeg', QUALITY); });
      if (blob?.type !== 'image/jpeg') throw new Error('no jpeg');
      return new Uint8Array(await blob.arrayBuffer());
    } finally { c.width = c.height = 0; }
  }

  /* rejects for a picture that this browser cannot read, such as HEIC outside Safari */
  async function shrink(bytes) {
    const img = await createImageBitmap(new Blob([bytes]), { imageOrientation: 'from-image' });
    try {
      const k = Math.min(1, LONG / Math.max(img.width, img.height));
      return await jpegOf(img.width * k, img.height * k, (c, g) => g.drawImage(img, 0, 0, c.width, c.height));
    } finally { img.close(); }
  }

  let lib = null;
  function pdfjs() {
    /* a file that did not arrive is asked for again with the next PDF */
    lib ??= import('./vendor/pdfjs/pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = HERE + 'pdf.worker.min.mjs'; return m; }).catch(e => { lib = null; throw e; });
    return lib;
  }
  /* pdf.js draws by the screen's own frames, and a tab that is not looked at has none. There it is drawn as for a printer,
     which waits for no frame. A page that was in the middle when the tab was left is drawn again from its start. */
  async function paint(page, viewport, canvas) {
    for (;;) {
      const away = document.hidden, task = page.render({ canvas, viewport, intent: away ? 'print' : 'display', background: '#fff' });
      let left = false;
      const leave = () => { if (document.hidden && !away) { left = true; task.cancel(); } };
      document.addEventListener('visibilitychange', leave);
      try { return await task.promise; } catch (e) { if (!left) throw e; } finally { document.removeEventListener('visibilitychange', leave); }
    }
  }
  async function openPdf(bytes) {
    const { getDocument } = await pdfjs();
    /* The bytes go to the worker and are gone from here, and the engine still needs its own: a copy goes.
       verbosity 0: what is wrong with a file of a customer is not written in the console. */
    const task = getDocument({ data: bytes.slice(), isEvalSupported: false, enableXfa: false, useWasm: false, wasmUrl: HERE, verbosity: 0 });
    let doc;
    /* a password is asked for by onPassword, and there is none here: it rejects */
    try { doc = await task.promise; } catch (e) { await task.destroy().catch(() => {}); throw e; }
    let last = Promise.resolve();
    const one = async i => {
      const page = await doc.getPage(i + 1);
      try {
        const flat = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: LONG / Math.max(flat.width, flat.height) });
        return await jpegOf(viewport.width, viewport.height, c => paint(page, viewport, c));
      } finally {
        page.cleanup();
        /* the page of the site goes on between two pages of the file */
        await new Promise(ok => { setTimeout(ok); });
      }
    };
    return {
      pages: doc.numPages,
      /* one page after the other, whoever asks */
      jpeg(i) { const p = last.then(() => one(i)); last = p.catch(() => {}); return p; },
      close: () => task.destroy(),
    };
  }

  ENGINE.useCanvas({ openPdf, shrink });
})();
