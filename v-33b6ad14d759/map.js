'use strict';
/* The map of the day planning screen. MAP, at the end of the file, is what the page uses.
   With a key it is Google's map with live traffic. Without one, or when Google refuses, it is the drawn map of the
   mockup: coast, main roads, parks and town names. */

const GEO = {
  coast: [[34.96, 32.8], [34.93, 32.62], [34.905, 32.52], [34.888, 32.44], [34.866, 32.38], [34.846, 32.33], [34.832, 32.28], [34.82, 32.24], [34.806, 32.2], [34.797, 32.166], [34.787, 32.13], [34.773, 32.1], [34.763, 32.075], [34.752, 32.05], [34.74, 32.025], [34.731, 32], [34.718, 31.965], [34.703, 31.93], [34.688, 31.895], [34.67, 31.85], [34.63, 31.78], [34.57, 31.7]],
  roads: [
    { w: 4.5, p: [[34.93, 32.56], [34.905, 32.47], [34.885, 32.4], [34.868, 32.34], [34.855, 32.29], [34.842, 32.24], [34.832, 32.2], [34.822, 32.166], [34.812, 32.135], [34.803, 32.108]] },
    { w: 4.5, p: [[34.803, 32.108], [34.798, 32.085], [34.793, 32.06], [34.787, 32.035], [34.78, 32.01], [34.772, 31.985], [34.765, 31.96], [34.75, 31.93]] },
    { w: 4.5, p: [[34.945, 32.47], [34.92, 32.4], [34.9, 32.33], [34.887, 32.27], [34.875, 32.21], [34.866, 32.165], [34.858, 32.12], [34.852, 32.085], [34.846, 32.05], [34.838, 32.015], [34.822, 31.975], [34.8, 31.94], [34.77, 31.9], [34.735, 31.855]] },
    { w: 4.5, p: [[35.02, 32.5], [34.99, 32.42], [34.972, 32.33], [34.965, 32.25], [34.968, 32.17], [34.975, 32.1], [34.972, 32.04], [34.96, 31.98], [34.94, 31.92], [34.91, 31.86]] },
    { w: 3.5, p: [[34.803, 32.118], [34.85, 32.113], [34.9, 32.108], [34.955, 32.104], [35.03, 32.098]] },
    { w: 4.5, p: [[34.793, 32.06], [34.83, 32.035], [34.87, 32.01], [34.91, 31.985], [34.95, 31.955], [34.99, 31.925], [35.04, 31.895], [35.1, 31.86]] },
    { w: 3, p: [[34.822, 32.17], [34.86, 32.167], [34.905, 32.163], [34.965, 32.158]] },
    { w: 3, p: [[34.857, 32.315], [34.9, 32.31], [34.95, 32.312], [35.02, 32.32]] },
    { w: 3, p: [[34.765, 31.945], [34.81, 31.938], [34.86, 31.925], [34.92, 31.91], [34.985, 31.9]] },
    { w: 3, p: [[34.9, 32], [34.885, 31.955], [34.86, 31.925], [34.83, 31.895], [34.8, 31.86]] },
    { w: 3, p: [[34.846, 32.05], [34.89, 32.055], [34.94, 32.06], [34.972, 32.062]] },
    { w: 2.5, p: [[34.842, 32.24], [34.865, 32.225], [34.887, 32.2], [34.905, 32.185]] },
    { w: 2.5, p: [[34.787, 32.035], [34.765, 32.02], [34.75, 32.0], [34.74, 31.975]] },
    { w: 2.2, p: [[34.795, 32.082], [34.824, 32.085], [34.852, 32.09], [34.887, 32.09], [34.92, 32.093], [34.957, 32.098]] },
    { w: 2.2, p: [[34.822, 32.185], [34.845, 32.183], [34.871, 32.186], [34.907, 32.18], [34.94, 32.178], [34.968, 32.175]] },
    { w: 2.2, p: [[34.905, 32.185], [34.897, 32.15], [34.89, 32.115], [34.887, 32.087], [34.89, 32.05], [34.895, 32.02], [34.9, 32]] },
    { w: 2.2, p: [[34.843, 32.166], [34.84, 32.146], [34.822, 32.128], [34.808, 32.112]] },
    { w: 2.2, p: [[34.842, 32.27], [34.866, 32.272], [34.889, 32.274], [34.913, 32.277], [34.968, 32.28]] },
    { w: 2.2, p: [[34.776, 32.1], [34.781, 32.08], [34.778, 32.055], [34.773, 32.03], [34.762, 32.018]] },
    { w: 2.2, p: [[34.789, 31.99], [34.795, 31.96], [34.798, 31.929], [34.811, 31.894], [34.82, 31.87]] },
    { w: 2.2, p: [[34.824, 32.085], [34.82, 32.068], [34.814, 32.05], [34.8, 32.03], [34.787, 32.035]] },
  ],
  parks: [
    [[34.79, 32.103], [34.825, 32.108], [34.83, 32.098], [34.795, 32.094]],
    [[34.925, 31.97], [34.965, 31.975], [34.972, 31.945], [34.93, 31.94]],
    [[34.836, 32.262], [34.845, 32.264], [34.846, 32.246], [34.838, 32.243]],
    [[34.811, 32.228], [34.823, 32.23], [34.82, 32.208], [34.807, 32.206]],
    [[34.925, 32.108], [34.945, 32.112], [34.948, 32.098], [34.928, 32.094]],
    [[34.735, 31.985], [34.758, 31.99], [34.752, 31.965], [34.728, 31.96]],
    [[34.985, 32.2], [35.02, 32.21], [35.03, 32.17], [34.99, 32.165]],
  ],
};

const MAP_PIN = 'M-7 -32h14a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6h-3l-4 6-4-6h-3a6 6 0 0 1-6-6v-14a6 6 0 0 1 6-6z';
/* A phone's map is small, and is held by fingers. (test/map_page.html has no phone.) */
/* the open map has its buttons at the left, and no stop stands under them. The strip above the list has none. */
const besideButtons = h => h > 240 ? 80 : 32;
const byHand = () => typeof PHONE !== 'undefined' && PHONE.matches;
/* The pins, the same on both maps. put() places one of them. */
function pinsHtml(model, put) {
  let h = '';
  for (const e of model.ends || []) {
    h += put(e, `<rect x="-13" y="-13" width="26" height="26" rx="7" fill="${e.ic === 'wh' ? '#101828' : '#344054'}" stroke="#fff" stroke-width="2"/>`
      + `<g transform="translate(-8,-8) scale(.667)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${IC[e.ic]}</g><title>${esc(e.name)}</title>`, '');
  }
  const order = [...model.stops].sort((a, b) => (a.id === model.sel) - (b.id === model.sel) || b.lat - a.lat);
  /* what a finger hits is larger than the pin, and lies under all of them, so it takes nothing from the one beside it */
  if (byHand()) for (const p of order) h += put(p, '<rect x="-22" y="-39" width="44" height="46" fill="transparent"/>', `class="pin" data-id="${esc(p.id)}"`);
  for (const p of order) {
    const on = p.id === model.sel || p.id === model.hov || p.on;
    const c = p.state === 'fail' ? ['#fff', 'var(--dng)', 'var(--dngT)'] : p.state === 'done' ? ['#fff', '#667085', '#344054'] : ['#fff', 'var(--pri)', 'var(--pri-p)'];
    h += put(p, `<path d="${MAP_PIN}" fill="${on ? c[1] : c[0]}" stroke="${c[1]}" stroke-width="2"/>`
      + `<text y="-14.5" font-size="12.5" font-weight="600" fill="${on ? '#fff' : c[2]}" text-anchor="middle">${p.n}</text><title>${esc(p.name)}</title>`, `class="pin" data-id="${esc(p.id)}"`);
  }
  return h;
}

const DRAWN = (() => {
  const KX = Math.cos(32.1 * Math.PI / 180);
  const far = (a, b) => Math.hypot((a[0] - b[0]) * KX, a[1] - b[1]);

  /* The route follows the drawn roads, the way a route on a real map follows real ones.
     The roads are cut where they cross, and each leg takes the shortest way along them. */
  const NET = (() => {
    const nodes = [], adj = [], edges = [], seen = new Map();
    const node = p => {
      const k = p[0].toFixed(4) + ',' + p[1].toFixed(4);
      if (!seen.has(k)) { seen.set(k, nodes.length); nodes.push(p); adj.push([]); }
      return seen.get(k);
    };
    const cross = (a, b, c, d) => {
      const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-12) return null;
      const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
      return t > 0 && t < 1 && u > 0 && u < 1 ? [a[0] + t * rx, a[1] + t * ry] : null;
    };
    const segs = [];
    GEO.roads.forEach((r, ri) => { for (let i = 1; i < r.p.length; i++) segs.push({ a: r.p[i - 1], b: r.p[i], ri, cuts: [] }); });
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i], t = segs[j];
      if (s.ri === t.ri) continue;
      const x = cross(s.a, s.b, t.a, t.b);
      if (x) { s.cuts.push(x); t.cuts.push(x); }
    }
    for (const s of segs) {
      const pts = [s.a, ...s.cuts.sort((p, q) => far(s.a, p) - far(s.a, q)), s.b];
      for (let i = 1; i < pts.length; i++) {
        const u = node(pts[i - 1]), v = node(pts[i]);
        if (u === v) continue;
        const d = far(pts[i - 1], pts[i]);
        adj[u].push([v, d]); adj[v].push([u, d]); edges.push([u, v]);
      }
    }
    /* the nearest point on any road */
    const snap = p => {
      let best = null;
      for (const [u, v] of edges) {
        const a = nodes[u], b = nodes[v], dx = (b[0] - a[0]) * KX, dy = b[1] - a[1], len = dx * dx + dy * dy;
        const t = Math.max(0, Math.min(1, (((p[0] - a[0]) * KX) * dx + (p[1] - a[1]) * dy) / len));
        const q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], d = far(p, q);
        if (!best || d < best.d) best = { q, d, u, v };
      }
      return best;
    };
    const OFF = 1.7;   /* a way off the drawn roads counts as longer, so the route prefers the roads */
    function route(A, B) {
      const a = snap(A), b = snap(B), direct = far(A, B) * OFF;
      if (!a || !b) return [A, B];
      if ((a.u === b.u && a.v === b.v) || (a.u === b.v && a.v === b.u)) {
        return a.d * OFF + far(a.q, b.q) + b.d * OFF < direct ? [A, a.q, b.q, B] : [A, B];
      }
      const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1), done = nodes.map(() => false);
      dist[a.u] = far(a.q, nodes[a.u]); dist[a.v] = far(a.q, nodes[a.v]);
      for (;;) {
        let k = -1;
        for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < Infinity && (k < 0 || dist[i] < dist[k])) k = i;
        if (k < 0) break;
        done[k] = true;
        for (const [v, d] of adj[k]) if (dist[k] + d < dist[v]) { dist[v] = dist[k] + d; prev[v] = k; }
      }
      const viaU = dist[b.u] + far(nodes[b.u], b.q), viaV = dist[b.v] + far(nodes[b.v], b.q);
      const end = viaU <= viaV ? b.u : b.v, along = Math.min(viaU, viaV);
      if (!(along < Infinity) || a.d * OFF + along + b.d * OFF >= direct) return [A, B];
      const mid = [];
      for (let k = end; k >= 0; k = prev[k]) mid.unshift(nodes[k]);
      return [A, a.q, ...mid, b.q, B];
    }
    return { route };
  })();
  let lineKey = '', linePts = [];
  function routed(line) {
    const key = line.map(p => p.lon.toFixed(4) + ',' + p.lat.toFixed(4)).join(';');
    if (key !== lineKey) {
      lineKey = key; linePts = [];
      for (let i = 1; i < line.length; i++) {
        const leg = NET.route([line[i - 1].lon, line[i - 1].lat], [line[i].lon, line[i].lat]);
        linePts.push(...(i > 1 ? leg.slice(1) : leg));
      }
    }
    return linePts;
  }
  let flat = null;   /* how the last picture turned a place into a point of it, and back */
  let host, model = { stops: [], line: [] }, opts = {}, view = { z: 1, ox: 0, oy: 0 }, drag = null, two = null, ro, raf, midY = 0;
  const fingers = new Map();

  function off() { ro?.disconnect(); if (host) host.onclick = host.onmouseover = host.onpointerdown = host.onpointermove = host.onpointerup = host.onpointercancel = null; host = flat = null; }
  function draw(el, m, o) {
    if (host !== el) { host = el; view = { z: 1, ox: 0, oy: 0 }; bind(); }
    model = m; if (o) opts = o;
    paint();
  }
  function paint() {
    if (!host || !host.isConnected) return;
    const W = host.clientWidth, H = host.clientHeight;
    if (!W || !H) return;
    const pts = model.about ? [model.about] : [...model.stops, ...(model.ends || [])];
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts.length ? pts : [{ lon: 34.78, lat: 32.3 }, { lon: 34.95, lat: 31.95 }]) {
      const x = p.lon * KX, y = -p.lat;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const hand = byHand(), padL = hand ? besideButtons(H) : 90, padX = hand ? 32 : 90, padT = hand ? H > 240 ? 84 : 46 : model.about ? 60 : 80, padB = hand ? 18 : 60;
    const s = Math.min((W - padL - padX) / Math.max(x1 - x0, .05), (H - padT - padB) / Math.max(y1 - y0, .05)) * view.z;
    const cx = (x0 + x1) / 2 - (model.about ? 0 : (padL - padX) / 2 / s), cy = (y0 + y1) / 2, my = midY = padT + (H - padT - padB) / 2;
    /* the place in the middle, for a pin that is put by hand. near: the closest this picture goes */
    if (model.about) opts.onMove?.({ lat: -(cy + (H / 2 - my - view.oy) / s), lon: (cx - view.ox / s) / KX, near: s > 20000 });
    const X = lon => ((lon * KX - cx) * s + W / 2 + view.ox).toFixed(1);
    const Y = lat => ((-lat - cy) * s + my + view.oy).toFixed(1);
    flat = { to: p => [(p.lon * KX - cx) * s + W / 2 + view.ox, (-p.lat - cy) * s + my + view.oy], from: ([x, y]) => ({ lon: ((x - W / 2 - view.ox) / s + cx) / KX, lat: -((y - my - view.oy) / s + cy) }) };
    const path = p => p.map(([a, b], i) => (i ? 'L' : 'M') + X(a) + ' ' + Y(b)).join('');
    const poly = p => p.map(([a, b]) => X(a) + ',' + Y(b)).join(' ');

    let h = `<svg width="${W}" height="${H}" role="img" aria-label="מפת המסלול">`;
    h += `<rect width="${W}" height="${H}" fill="var(--map)"/>`;
    h += `<polygon points="${poly([...GEO.coast, [33.6, 31.7], [33.6, 32.8]])}" fill="var(--water)"/>`;
    for (const p of GEO.parks) h += `<polygon points="${poly(p)}" fill="var(--park)" stroke="var(--park)" stroke-width="6" stroke-linejoin="round"/>`;
    h += '<g fill="none" stroke-linecap="round" stroke-linejoin="round">';
    for (const r of GEO.roads) h += `<path d="${path(r.p)}" stroke="#DFE3E8" stroke-width="${r.w + 2}"/>`;
    for (const r of GEO.roads) h += `<path d="${path(r.p)}" stroke="#fff" stroke-width="${r.w}"/>`;
    h += '</g>';
    h += `<text x="${X(34.62)}" y="${Y(32.1)}" font-size="12.5" font-style="italic" fill="#7F9BCB" text-anchor="middle">הים התיכון</text>`;
    if (model.line.length > 1) {
      /* the drawn roads are only a picture: over real addresses the line stays straight and dashed */
      const d = path(model.straight ? model.line.map(p => [p.lon, p.lat]) : routed(model.line));
      h += `<path d="${d}" fill="none" stroke="#fff" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      h += `<path d="${d}" fill="none" stroke="${model.past ? '#667085' : 'var(--pri)'}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"${model.preview ? ' stroke-dasharray="1 9"' : model.straight ? ' stroke-dasharray="7 8"' : ''}/>`;
    }
    for (const a of model.shapes || []) h += `<polygon class="area" points="${poly(a.map(p => [p.lon, p.lat]))}" fill="var(--pri)" fill-opacity=".13" stroke="var(--pri)" stroke-width="3" stroke-linejoin="round"/>`;
    /* a town's name moves aside, or is left out, when a pin stands on it */
    const taken = [];
    for (const p of model.stops) taken.push([+X(p.lon) - 16, +Y(p.lat) - 36, +X(p.lon) + 16, +Y(p.lat) + 4]);
    for (const e of model.ends || []) taken.push([+X(e.lon) - 16, +Y(e.lat) - 16, +X(e.lon) + 16, +Y(e.lat) + 16]);
    const hits = b => taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    for (const k in CITY) {
      const [lon, lat, n] = CITY[k], x = +X(lon), y = +Y(lat), w = n.length * 6.4 + 8;
      if (x < -60 || x > W + 60 || y < -30 || y > H + 30) continue;
      for (const [dx, dy] of [[0, 17], [w / 2 + 20, 4], [-w / 2 - 20, 4], [0, 34], [0, -44], [w / 2 + 20, 24], [-w / 2 - 20, 24]]) {
        const b = [x + dx - w / 2, y + dy - 12, x + dx + w / 2, y + dy + 4];
        if (hits(b)) continue;
        taken.push(b);
        h += `<text x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}" font-size="11.5" font-weight="500" fill="#7A8699" text-anchor="middle" paint-order="stroke" stroke="#EEF1F4" stroke-width="3" stroke-linejoin="round">${n}</text>`;
        break;
      }
    }
    h += pinsHtml(model, (p, body, cls) => `<g ${cls} transform="translate(${X(p.lon)},${Y(p.lat)})">${body}</g>`);
    host.innerHTML = h + '</svg>';
  }
  function bind() {
    ro?.disconnect();
    ro = new ResizeObserver(() => paint()); ro.observe(host);
    host.onclick = e => { const p = e.target.closest('.pin'); if (p && !host._moved) opts.onPick?.(p.dataset.id); };
    host.onmouseover = e => { const p = e.target.closest('.pin'); opts.onHover?.(p ? p.dataset.id : null); };
    /* where a finger is, in the map's own measure */
    const spot = e => { const r = host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pair = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
    fingers.clear(); two = drag = null;
    host.onpointerdown = e => {
      if (e.pointerType === 'touch') {
        if (e.isPrimary) { fingers.clear(); host._moved = false; }
        fingers.set(e.pointerId, spot(e));
        if (fingers.size === 2) { drag = null; two = pair(); host._moved = true; for (const id of fingers.keys()) host.setPointerCapture(id); return; }
        if (fingers.size > 2) return;
        /* a pin may be under the finger that moves the map. It is a press on the pin only if the finger did not move. */
        drag = { x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy, touch: true };
        return;
      }
      if (e.target.closest('.pin')) return;
      drag = { x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy }; host._moved = false;
      host.setPointerCapture(e.pointerId); host.style.cursor = 'grabbing';
    };
    host.onpointermove = e => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, spot(e));
      if (two && fingers.size > 1) {
        /* the place between the two fingers stays between them */
        const now = pair(), z = Math.max(.5, Math.min(6, view.z * now.d / two.d)), f = z / view.z, cx = host.clientWidth / 2;
        view.ox = now.x - cx - (two.x - cx - view.ox) * f; view.oy = now.y - midY - (two.y - midY - view.oy) * f; view.z = z;
        two = now;
        cancelAnimationFrame(raf); raf = requestAnimationFrame(paint);
        return;
      }
      if (!drag) return;
      if (drag.touch && !host._moved) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 6) return;
        host.setPointerCapture(e.pointerId);   /* what is under the finger is drawn again, and the map goes on hearing it */
      }
      const k = host.getBoundingClientRect().width / host.offsetWidth || 1;
      view.ox = drag.ox + (e.clientX - drag.x) / k; view.oy = drag.oy + (e.clientY - drag.y) / k;
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) host._moved = true;
      cancelAnimationFrame(raf); raf = requestAnimationFrame(paint);
    };
    host.onpointerup = host.onpointercancel = e => {
      fingers.delete(e.pointerId); two = drag = null; host.style.cursor = '';
      /* one of the two fingers was lifted, and the other goes on moving the map */
      if (fingers.size === 1) { const r = host.getBoundingClientRect(), [x, y] = [...fingers.values()][0]; drag = { x: x + r.left, y: y + r.top, ox: view.ox, oy: view.oy, touch: true }; }
    };
  }
  return {
    draw, off,
    flat: () => host?.isConnected ? flat : null,
    zoom(f) { view.z = Math.max(.5, Math.min(6, view.z * f)); view.ox *= f; view.oy *= f; paint(); },
    fit() { view = { z: 1, ox: 0, oy: 0 }; paint(); },
    hover(id) { if (model.hov !== id) { model.hov = id; paint(); } },
  };
})();

/* Google's map. One map object for the whole visit, moved from screen to screen: Google counts, and may bill, every
   map that is created. */
const GMAP = (() => {
  let maps, box, map, layer, over, lines = [], shapes = [], model = { stops: [], line: [] }, opts = {}, framed = '', type = 'roadmap';
  const at = p => new maps.LatLng(p.lat, p.lon);

  function make(m) {
    maps = m;
    box = document.createElement('div');
    box.style.cssText = 'position:absolute;inset:0';
    map = new maps.Map(box, { center: { lat: 32.12, lng: 34.86 }, zoom: 11, disableDefaultUI: true, gestureHandling: 'greedy', clickableIcons: false });
    new maps.TrafficLayer().setMap(map);
    /* zoom 16: streets and houses are seen, as in the app (rule 23) */
    map.addListener('bounds_changed', () => { const c = map.getCenter(); if (model.about) opts.onMove?.({ lat: c.lat(), lon: c.lng(), near: map.getZoom() >= 16 }); });
    over = new maps.OverlayView();
    over.onAdd = () => {
      layer = document.createElement('div');
      layer.style.cssText = 'position:absolute;left:0;top:0;direction:ltr';
      layer.onclick = e => { const p = e.target.closest('.pin'); if (p) opts.onPick?.(p.dataset.id); };
      layer.onmouseover = e => opts.onHover?.(e.target.closest('.pin')?.dataset.id ?? null);
      layer.onmouseleave = () => opts.onHover?.(null);
      maps.OverlayView.preventMapHitsFrom(layer);
      over.getPanes().overlayMouseTarget.append(layer);
    };
    over.draw = pins;
    over.onRemove = () => layer.remove();
    over.setMap(map);
  }
  function pins() {
    const pr = over.getProjection();
    if (!layer || !pr) return;
    layer.innerHTML = pinsHtml(model, (p, body, cls) => {
      const q = pr.fromLatLngToDivPixel(at(p));
      return `<svg width="1" height="1" style="position:absolute;overflow:visible;pointer-events:none;left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px"><g ${cls} style="pointer-events:auto;cursor:${cls ? 'pointer' : 'default'}">${body}</g></svg>`;
    });
  }
  function drawLines() {
    for (const l of lines) l.setMap(null);
    lines = [];
    const color = model.past ? '#667085' : '#2563EB';
    let from = null, gap = false;
    for (const to of model.line) {
      if (!TRAVEL.placed(to)) { gap = true; continue; }
      if (from) {
        /* without Google's road, or past a stop nobody can place, the line is dashed: an estimate, not a road */
        const road = gap ? null : TRAVEL.road(from, to), path = (road || [from, to]).map(at);
        const dash = (icon, repeat) => ({ strokeOpacity: 0, icons: [{ icon: { strokeColor: color, strokeWeight: 4, strokeOpacity: 1, ...icon }, offset: '0', repeat }] });
        if (road && !model.preview) lines.push(new maps.Polyline({ map, path, clickable: false, zIndex: 1, strokeColor: '#fff', strokeWeight: 8 }));
        lines.push(new maps.Polyline({ map, path, clickable: false, zIndex: 2, strokeColor: color, strokeWeight: 4.5,
          ...(model.preview ? dash({ path: 'M 0,0 0,0.1' }, '10px') : road ? {} : dash({ path: 'M 0,-1 0,1', scale: 3 }, '15px')) }));
      }
      from = to; gap = false;
    }
  }
  function drawShapes() {
    for (const s of shapes) s.setMap(null);
    shapes = (model.shapes || []).map(a => new maps.Polygon({ map, paths: a.map(at), clickable: false, zIndex: 3, strokeColor: '#2563EB', strokeWeight: 3, fillColor: '#2563EB', fillOpacity: .13 }));
  }
  function fit() {
    if (!map) return;
    if (model.about) { map.setCenter(at(model.about)); map.setZoom(model.about.zoom); return; }
    const pts = [...model.stops, ...(model.ends || [])], b = new maps.LatLngBounds();
    if (!pts.length) return;
    for (const p of pts) b.extend(at(p));
    for (const l of lines) l.getPath().forEach(p => b.extend(p));
    if (b.getNorthEast().equals(b.getSouthWest())) { map.setCenter(b.getCenter()); map.setZoom(14); }
    else map.fitBounds(b, byHand() ? { top: 46, right: 32, bottom: 18, left: besideButtons(box.clientHeight) } : { top: 80, right: 90, bottom: 60, left: 90 });
  }
  return {
    make,
    draw(el, m, o) {
      const moved = box.parentNode !== el;
      if (moved) el.replaceChildren(box);
      model = m; if (o) opts = o;
      /* from above, only in the window that asked for it */
      const to = m.about && opts.sat ? 'hybrid' : 'roadmap';
      if (to !== type) map.setMapTypeId(type = to);
      drawLines(); drawShapes(); pins();
      /* only other points move the map. A tap on a stop, a new order or new times leave it where the mover put it. */
      const key = [...m.stops, ...(m.ends || [])].map(p => p.lat + ',' + p.lon).sort().join(';');
      if (moved || key !== framed) { framed = key; fit(); }
    },
    zoom(f) { map.setZoom(map.getZoom() + (f > 1 ? 1 : -1)); },
    fit,
    /* from the corner of the box the map stands in, which is where the pointer is measured too */
    flat() {
      const pr = map && box.isConnected && over.getProjection();
      return !pr ? null : { to: p => { const q = pr.fromLatLngToContainerPixel(at(p)); return [q.x, q.y]; },
        from: ([x, y]) => { const c = pr.fromContainerPixelToLatLng(new maps.Point(x, y)); return { lat: c.lat(), lon: c.lng() }; } };
    },
    hover(id) { if (model.hov !== id) { model.hov = id; pins(); } },
  };
})();

const MAP = (() => {
  let kind = GOOGLE.hasKey() ? 'loading' : 'drawn', last = null, started = false;
  function show() {
    if (!last || !last[0].isConnected) return;
    const [el, m, o] = last, ok = TRAVEL.placed;
    const seen = { ...m, stops: m.stops.filter(ok), ends: (m.ends || []).filter(ok) };
    if (kind === 'google') GMAP.draw(el, seen, o);
    else if (kind === 'drawn') DRAWN.draw(el, { ...seen, line: m.line.filter(ok), straight: GOOGLE.hasKey() || GOOGLE.without() }, o);
  }
  function turn(to) {
    kind = to;
    if (last) { DRAWN.off(); last[0].replaceChildren(); show(); last[2]?.onKind?.(kind); }
  }
  GOOGLE.onFail(() => turn('drawn'));
  /* The pictures from above come from another address of Google than the streets. A page that does not allow it would show grey. */
  let noSat = false;
  addEventListener('securitypolicyviolation', e => { if (!noSat && last?.[2]?.sat && e.effectiveDirective === 'img-src' && e.blockedURI.startsWith('https:')) { noSat = true; last[2].onKind?.(kind); } });
  return {
    draw(el, m, o) {
      last = [el, m, o || last?.[2]];
      if (kind === 'loading' && !started) {
        started = true;
        GOOGLE.load().then(maps => { if (maps) { GMAP.make(maps); turn('google'); } });
      }
      show();
    },
    zoom(f) { if (kind === 'google') GMAP.zoom(f); else DRAWN.zoom(f); },
    fit() { if (kind === 'google') GMAP.fit(); else DRAWN.fit(); },
    hover(id) { if (kind === 'google') GMAP.hover(id); else DRAWN.hover(id); },
    kind: () => kind,
    /* {to({lat, lon}) → [x, y], from([x, y]) → {lat, lon}} of the picture as it stands now, or null while there is none.
       draw() also takes shapes: [[{lat, lon}]], areas that were drawn by hand, and on: true of a stop, for a filled pin. */
    flat: () => kind === 'google' ? GMAP.flat() : kind === 'drawn' ? DRAWN.flat() : null,
    /* the picture from above can be asked for, with sat: true beside onMove */
    sat: () => kind === 'google' && !noSat,
    /* a point can be chosen: draw(el, {stops: [], line: [], about: {lat, lon, zoom}}, {onMove}) */
    picks: true,
    /* What the small note on the map says. The colors of the roads are of this moment, also when another day is planned. */
    note: () => kind === 'google' ? 'הפקקים על המפה הם של עכשיו' : kind === 'loading' ? 'המפה נטענת'
      : GOOGLE.hasKey() ? 'המפה של Google לא נטענה. הקו בין העצירות משוער' : GOOGLE.without() ? 'מפה להמחשה. הקו בין העצירות משוער' : 'מפה להמחשה',
  };
})();
