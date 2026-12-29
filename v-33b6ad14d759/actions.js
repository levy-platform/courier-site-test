'use strict';
/* ---------- actions that belong to no single screen ---------- */
ACT.go = b => { if (b.dataset.tab) U.col.tab = b.dataset.tab; go(b.dataset.to); };
ACT.day = b => { if (b.dataset.day) go('day', { day: +b.dataset.day, stop: b.dataset.stop || null, dtab: 'stops' }); };
ACT.xl = b => { const [r, c, r2, c2] = b.dataset.sel.split(',').map(Number); XL.open(b.dataset.f, { m: +b.dataset.m || undefined, sel: [r, c, r2, c2] }); };
ACT.ai = (b, e) => { if (!(e?.detail > 1)) AI.toggle(); };
ACT.aisug = b => AI.ask(b.textContent);
ACT.aiclear = () => AI.clear();
ACT.aiback = () => AI.back();
const openStop = id => { const x = byId(id); if (x) go('day', { day: x.day, stop: id, dtab: 'stops' }); };
