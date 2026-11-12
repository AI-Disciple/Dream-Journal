/* Nocturne hero scenes — calm, softly stylised landscapes drawn as procedural SVG.
   Three moods follow the clock: night skies after dark, a lake through a window in the morning,
   and riverside cities through the day. Each mood has variations that rotate between visits. */
(() => {
  const W = 400, H = 300;
  let uidN = 0;
  const uid = () => `sc${++uidN}`;
  const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const n1 = (v) => Math.round(v * 10) / 10;
  const P = (a) => a.map((p) => `${n1(p[0])},${n1(p[1])}`).join(" ");
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  const stopsOf = (stops) => stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("");
  const lin = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stopsOf(stops)}</linearGradient>`;
  const rad = (id, stops, cx = 0.5, cy = 0.5, r = 0.5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stopsOf(stops)}</radialGradient>`;
  const blur = (id, d) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${d}"/></filter>`;

  // ---------- shared shapes ----------
  function stars(r, n, { x0 = 0, x1 = W, y0 = 0, y1 = H, keep = () => true, big = 0.07 } = {}) {
    let out = "";
    for (let i = 0; i < n; i++) {
      const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0);
      if (!keep(x, y)) continue;
      const isBig = r() > 1 - big;
      const rr = isBig ? 1.05 + r() * 0.5 : 0.3 + r() * 0.55;
      const op = isBig ? 0.85 : 0.3 + r() * 0.55;
      const tw = r() < 0.2 ? ` class="tw" style="animation-delay:${(r() * 6).toFixed(1)}s;animation-duration:${(3 + r() * 4).toFixed(1)}s"` : "";
      if (isBig) out += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${(rr * 3.2).toFixed(1)}" fill="#e9e4ff" opacity=".12"/>`;
      out += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${rr.toFixed(2)}" fill="#fffaf0" opacity="${op.toFixed(2)}"${tw}/>`;
    }
    return out;
  }

  // midpoint-displacement ridge; returns the closed path and a height lookup
  function ridge(r, base, amp, rough = 0.52, iters = 7, minY = 60) {
    let ys = [base + (r() - 0.5) * amp, base + (r() - 0.5) * amp];
    let a = amp;
    for (let i = 0; i < iters; i++) {
      const next = [];
      for (let j = 0; j < ys.length - 1; j++) next.push(ys[j], (ys[j] + ys[j + 1]) / 2 + (r() - 0.5) * a);
      next.push(ys[ys.length - 1]);
      ys = next; a *= rough;
    }
    ys = ys.map((y) => Math.max(minY, y));
    const step = (W + 20) / (ys.length - 1);
    const d = `M-10,${H + 10} ` + ys.map((y, i) => `L${n1(-10 + i * step)},${n1(y)}`).join(" ") + ` L${W + 10},${H + 10} Z`;
    const at = (x) => { const k = Math.max(0, Math.min(ys.length - 1.001, (x + 10) / step)); const i = Math.floor(k); return ys[i] + (ys[i + 1] - ys[i]) * (k - i); };
    const line = ys.map((y, i) => `${i ? "L" : "M"}${n1(-10 + i * step)},${n1(y)}`).join(" ");
    return { d, at, line };
  }

  // a conifer silhouette, tip at (x, by - h), standing on by
  function pine(r, x, by, h, w, tiers = 6 + Math.floor(r() * 5)) {
    const top = by - h, body = h * 0.93, dy = body / tiers;
    const right = [[x, top]];
    for (let i = 0; i < tiers; i++) {
      const t = (i + 1) / tiers;
      const y = top + body * t;
      const hw = (w / 2) * (0.18 + 0.82 * Math.pow(t, 0.9)) * (0.82 + r() * 0.36);
      right.push([x + hw * 0.32, y - dy * 0.62], [x + hw, y + r() * dy * 0.15]);
    }
    right.push([x + w * 0.05, by - h * 0.05], [x + w * 0.05, by]);
    const left = right.slice(1).map(([px, py]) => [2 * x - px + (r() - 0.5) * w * 0.06, py + (r() - 0.5) * dy * 0.2]).reverse();
    return P([...right, ...left]);
  }

  // ======================================================================
  // NIGHT
  // ======================================================================
  function nightForest(seed) {
    const r = rng(seed), id = uid();
    const C = [206, 176];
    let s = `<defs>${rad(id + "k", [[0, "#3b4180"], [0.42, "#232853"], [1, "#0c0e22"]], 0.515, 0.58, 0.62)}
      ${rad(id + "m", [[0, "#ddd6f6", 0.55], [0.55, "#a49bd6", 0.16], [1, "#a49bd6", 0]])}
      ${rad(id + "v", [[0.45, "#05061a", 0], [1, "#05061a", 0.9]], 0.515, 0.58, 0.72)}
      ${blur(id + "b", 7)}</defs>`;
    s += `<rect width="${W}" height="${H}" fill="url(#${id}k)"/>`;
    s += `<g transform="rotate(-32 ${C[0]} ${C[1]})"><ellipse cx="${C[0]}" cy="${C[1]}" rx="250" ry="30" fill="url(#${id}m)" filter="url(#${id}b)"/>
      ${stars(r, 190, { x0: -60, x1: 460, y0: C[1] - 22, y1: C[1] + 22, big: 0.03 })}</g>`;
    s += stars(r, 170);
    s += `<g class="shoot" style="animation-delay:4s"><line x1="250" y1="96" x2="282" y2="80" stroke="#fffaf0" stroke-width="1" stroke-linecap="round" opacity=".8"/></g>`;
    // canopy: conifers seen from below, converging on the open sky
    const layers = [
      { n: 20, rt: [58, 78], w: [18, 28], col: "#2b3168", op: 0.75 },
      { n: 15, rt: [82, 108], w: [30, 46], col: "#191d47", op: 0.92 },
      { n: 11, rt: [114, 150], w: [48, 74], col: "#0b0d25", op: 1 },
    ];
    for (const L of layers) {
      const off = r() * Math.PI * 2;
      let g = "";
      for (let i = 0; i < L.n; i++) {
        const th = off + (i * Math.PI * 2) / L.n + (r() - 0.5) * 0.35;
        const rt = L.rt[0] + r() * (L.rt[1] - L.rt[0]);
        const w = L.w[0] + r() * (L.w[1] - L.w[0]);
        const tx = C[0] + rt * Math.cos(th), ty = C[1] + rt * Math.sin(th);
        g += `<polygon transform="translate(${n1(tx)} ${n1(ty)}) rotate(${n1((th * 180) / Math.PI - 90)})" points="${pine(r, 0, 420, 420, w, 16 + Math.floor(r() * 8))}"/>`;
      }
      s += `<g fill="${L.col}" opacity="${L.op}">${g}</g>`;
    }
    s += `<rect width="${W}" height="${H}" fill="url(#${id}v)"/>`;
    return s;
  }

  function nightPeaks(seed) {
    const r = rng(seed), id = uid();
    let s = `<defs>${lin(id + "k", [[0, "#0e1230"], [0.5, "#252c5e"], [0.78, "#46467c"], [1, "#806d9b"]])}
      ${rad(id + "h", [[0, "#f7edd2", 0.42], [1, "#f7edd2", 0]])}
      ${lin(id + "f", [[0, "#c9c3ea", 0], [0.5, "#c9c3ea", 0.16], [1, "#c9c3ea", 0]])}
      <mask id="${id}c"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="318" cy="98" r="14" fill="#000"/></mask>
      ${blur(id + "b", 4)}</defs>`;
    s += `<rect width="${W}" height="${H}" fill="url(#${id}k)"/>`;
    s += stars(r, 230, { y1: 215, keep: (x, y) => y < 120 + r() * 100 });
    s += `<circle cx="310" cy="104" r="46" fill="url(#${id}h)"/><circle cx="310" cy="104" r="15" fill="#f8efd8" mask="url(#${id}c)"/>`;
    const L1 = ridge(r, 196, 150, 0.48, 7, 118);
    s += `<path d="${L1.d}" fill="#3b4178"/><path d="${L1.line}" fill="none" stroke="#a9a8d8" stroke-width=".8" opacity=".55"/>`;
    s += `<rect x="0" y="182" width="${W}" height="60" fill="url(#${id}f)" class="drift"/>`;
    const L2 = ridge(r, 228, 70, 0.5, 7, 150);
    s += `<path d="${L2.d}" fill="#2a2f5d"/><path d="${L2.line}" fill="none" stroke="#7f80b4" stroke-width=".6" opacity=".35"/>`;
    s += `<rect x="0" y="222" width="${W}" height="40" fill="url(#${id}f)" opacity=".8"/>`;
    const L3 = ridge(r, 252, 40, 0.55, 7, 180);
    s += `<path d="${L3.d}" fill="#1b1e42"/>`;
    const L4 = ridge(r, 280, 22, 0.55, 7, 200);
    let trees = "";
    for (let x = -6; x < W + 6; x += 4 + r() * 9) { const h = 10 + r() * 24; trees += `<polygon points="${pine(r, x, L4.at(x) + 3, h, h * 0.36)}"/>`; }
    s += `<g fill="#0e1029">${trees}<path d="${L4.d}"/></g>`;
    return s;
  }

  function nightLake(seed) {
    const r = rng(seed), id = uid();
    const hz = 206;
    let s = `<defs>${lin(id + "k", [[0, "#0d1130"], [0.55, "#232a5c"], [1, "#4b4a7e"]])}
      ${lin(id + "w", [[0, "#2d3266"], [1, "#0b0d24"]])}
      ${rad(id + "m", [[0, "#ddd6f6", 0.5], [0.6, "#a49bd6", 0.14], [1, "#a49bd6", 0]])}
      ${blur(id + "b", 6)}<clipPath id="${id}q"><rect y="${hz}" width="${W}" height="${H - hz}"/></clipPath></defs>`;
    let sky = `<rect width="${W}" height="${hz}" fill="url(#${id}k)"/>`;
    sky += `<g transform="rotate(68 150 120)"><ellipse cx="150" cy="120" rx="220" ry="26" fill="url(#${id}m)" filter="url(#${id}b)"/>${stars(r, 150, { x0: -80, x1: 380, y0: 102, y1: 138, big: 0.03 })}</g>`;
    sky += stars(r, 170, { y1: hz });
    const hills = ridge(r, hz - 12, 36, 0.5, 7, 140);
    let shore = `<path d="${hills.d}" fill="#20255a"/>`;
    let tl = "";
    for (let x = -4; x < W + 4; x += 2 + r() * 4) { const h = 5 + r() * 13 + (x < 90 || x > 320 ? 8 : 0); tl += `<polygon points="${pine(r, x, hz + 1, h, h * 0.4)}"/>`; }
    shore += `<g fill="#111433">${tl}</g>`;
    s += sky + shore;
    s += `<rect y="${hz}" width="${W}" height="${H - hz}" fill="url(#${id}w)"/>`;
    s += `<g clip-path="url(#${id}q)"><g transform="translate(0 ${2 * hz + 2}) scale(1 -1)" opacity=".32">${sky}${shore}</g></g>`;
    let rip = "";
    for (let i = 0; i < 26; i++) { const y = hz + 4 + Math.pow(r(), 1.4) * (H - hz - 4); const x = r() * W; rip += `<line x1="${n1(x)}" y1="${n1(y)}" x2="${n1(x + 12 + r() * 40)}" y2="${n1(y)}" stroke="#c9c6f0" stroke-width=".6" opacity="${(0.08 + r() * 0.14).toFixed(2)}"/>`; }
    s += rip;
    let reeds = "";
    for (let i = 0; i < 46; i++) {
      const left = i < 26, x = left ? r() * 90 : W - r() * 70, h = 18 + r() * 46 * (left ? 1 - x / 110 : 1 - (W - x) / 90);
      const bend = (r() - 0.5) * 14;
      reeds += `<path d="M${n1(x)},${H + 2} Q${n1(x + bend * 0.3)},${n1(H - h * 0.6)} ${n1(x + bend)},${n1(H - h)}" stroke="#07081a" stroke-width="${(1 + r() * 1.2).toFixed(1)}" fill="none" stroke-linecap="round"/>`;
    }
    s += reeds;
    return s;
  }

  // ======================================================================
  // MORNING — a lake through a window
  // ======================================================================
  function lakeView(r, id, o) {
    const hz = o.hz;
    let s = `<defs>${lin(id + "k", o.sky)}${lin(id + "w", o.water)}
      ${rad(id + "h", [[0, "#fff6df", 0.85], [0.35, "#ffe2b8", 0.35], [1, "#ffd9b0", 0]])}
      ${blur(id + "b", 5)}<clipPath id="${id}q"><rect y="${hz}" width="${W}" height="${H - hz}"/></clipPath></defs>`;
    let land = `<rect width="${W}" height="${hz}" fill="url(#${id}k)"/>`;
    land += `<circle cx="${o.sunX}" cy="${hz - o.sunUp}" r="78" fill="url(#${id}h)"/><circle cx="${o.sunX}" cy="${hz - o.sunUp}" r="13" fill="#fff8e8"/>`;
    for (let i = 0; i < 3; i++) land += `<ellipse cx="${n1(60 + r() * 280)}" cy="${n1(70 + r() * 60)}" rx="${n1(40 + r() * 50)}" ry="${n1(4 + r() * 5)}" fill="#fff4ea" opacity=".45" filter="url(#${id}b)"/>`;
    const hills = ridge(r, hz - 16, 30, 0.5, 7, 120);
    land += `<path d="${hills.d}" fill="${o.hills}"/>`;
    const far = ridge(r, hz - 3, 7, 0.5, 6, 150);
    land += `<path d="${far.d}" fill="${o.far}"/>`;
    let tl = "";
    for (let x = -4; x < W + 4; x += 2.5 + r() * 4) { const h = 4 + r() * 9; tl += `<polygon points="${pine(r, x, hz + 0.5, h, h * 0.42)}"/>`; }
    land += `<g fill="${o.far}">${tl}</g>`;
    // side shores with taller trees
    let sides = "";
    const shoreL = (x) => hz + 2 + Math.pow(Math.max(0, 1 - x / o.leftTo), 1.6) * 60;
    const shoreR = (x) => hz + 2 + Math.pow(Math.max(0, (x - o.rightFrom) / (W - o.rightFrom)), 1.6) * 50;
    sides += `<path d="M-10,${H} L-10,${n1(shoreL(0))} ${Array.from({ length: 14 }, (_, i) => { const x = (o.leftTo * i) / 13; return `L${n1(x)},${n1(shoreL(x))}`; }).join(" ")} L${o.leftTo},${hz + 2} Q${n1(o.leftTo * 0.55)},${hz + 30} ${n1(o.leftTo * 0.1)},${H + 10} Z"/>`;
    for (let x = -8; x < o.leftTo; x += 3 + r() * 6) { const k = 1 - x / o.leftTo; const h = 8 + k * k * 70 + r() * 10; sides += `<polygon points="${pine(r, x, shoreL(x) + 1, h, h * 0.36)}"/>`; }
    sides += `<path d="M${n1(W - (W - o.rightFrom) * 0.1)},${H + 10} Q${n1(o.rightFrom + (W - o.rightFrom) * 0.45)},${hz + 26} ${o.rightFrom},${hz + 2} ${Array.from({ length: 12 }, (_, i) => { const x = o.rightFrom + ((W + 10 - o.rightFrom) * i) / 11; return `L${n1(x)},${n1(shoreR(x))}`; }).join(" ")} L${W + 10},${H} Z"/>`;
    for (let x = o.rightFrom; x < W + 8; x += 3 + r() * 6) { const k = (x - o.rightFrom) / (W - o.rightFrom); const h = 8 + k * k * 58 + r() * 10; sides += `<polygon points="${pine(r, x, shoreR(x) + 1, h, h * 0.36)}"/>`; }
    const sideG = `<g fill="${o.near}">${sides}</g>`;
    let s2 = land;
    s2 += `<rect y="${hz}" width="${W}" height="${H - hz}" fill="url(#${id}w)"/>`;
    s2 += `<g clip-path="url(#${id}q)"><g transform="translate(0 ${2 * hz + 1}) scale(1 -1)" opacity=".28">${land}${sideG}</g></g>`;
    let gl = "";
    for (let i = 0; i < 16; i++) { const y = hz + 3 + i * i * 0.34 + i * 1.6; const w = Math.max(4, 34 - i * 1.6) * (0.6 + r() * 0.6); gl += `<rect class="glint" style="animation-delay:${(r() * 3).toFixed(1)}s" x="${n1(o.sunX - w / 2 + (r() - 0.5) * 8)}" y="${n1(y)}" width="${n1(w)}" height="1.3" rx=".6" fill="#fff4dc" opacity="${(0.75 - i * 0.035).toFixed(2)}"/>`; }
    s2 += gl;
    s2 += sideG;
    if (o.jetty) {
      s2 += `<polygon points="182,${hz + 22} 194,${hz + 22} 214,${H} 160,${H}" fill="#8a6f63"/><polygon points="182,${hz + 22} 194,${hz + 22} 194,${hz + 24} 182,${hz + 24}" fill="#6b5450"/>`;
      for (let i = 0; i < 9; i++) { const t = i / 8, y = hz + 22 + t * (H - hz - 22), xl = 182 - 22 * t, xr = 194 + 20 * t; s2 += `<line x1="${n1(xl)}" y1="${n1(y)}" x2="${n1(xr)}" y2="${n1(y)}" stroke="#6b5450" stroke-width=".6" opacity=".6"/>`; }
      s2 += `<path d="M236,${hz + 30} q16,6 34,0 l-3,4 q-14,4 -28,0 z" fill="#5b4a52"/><line x1="216" y1="${hz + 28}" x2="238" y2="${hz + 31}" stroke="#5b4a52" stroke-width=".5" opacity=".7"/>`;
    }
    s2 += `<g class="drift"><ellipse cx="120" cy="${hz + 2}" rx="110" ry="5" fill="#fff8ef" opacity=".5" filter="url(#${id}b)"/><ellipse cx="300" cy="${hz + 6}" rx="90" ry="4" fill="#fff8ef" opacity=".4" filter="url(#${id}b)"/></g>`;
    return s + s2;
  }

  function sprig(x, y) {
    return `<g transform="translate(${x} ${y})"><path d="M-7,0 Q-9,-12 -5,-16 L5,-16 Q9,-12 7,0 Z" fill="#e8ded2"/><path d="M-5,-16 L5,-16" stroke="#d6c9ba" stroke-width="1"/>
      <g stroke="#8d9c84" stroke-width=".9" fill="none" stroke-linecap="round"><path d="M0,-16 Q-2,-34 -10,-48"/><path d="M0,-16 Q3,-30 12,-42"/><path d="M-1,-22 Q-8,-30 -16,-32"/></g>
      <g fill="#9eae94">${[[-10, -48], [-7, -42], [-4, -34], [12, -42], [9, -36], [6, -28], [-16, -32], [-11, -29]].map(([a, b], i) => `<ellipse cx="${a}" cy="${b}" rx="2.6" ry="1.6" transform="rotate(${i * 37} ${a} ${b})"/>`).join("")}</g></g>`;
  }

  function morningWindow(seed, variant) {
    const r = rng(seed), id = uid();
    const V = [
      { hz: 212, sunX: 232, sunUp: 24, sky: [[0, "#aebfdc"], [0.55, "#efcfc6"], [1, "#fbd9ae"]], water: [[0, "#f6d4b4"], [0.5, "#d3c0cc"], [1, "#9eaccb"]], hills: "#a4a6c7", far: "#7d84ab", near: "#4b5577", leftTo: 140, rightFrom: 300, wall: ["#f3e2d2", "#e7cdb9"], frame: "#fbf3ea" },
      { hz: 214, sunX: 150, sunUp: 15, sky: [[0, "#c5c9e2"], [0.5, "#f3d3c9"], [1, "#fde2bd"]], water: [[0, "#f9dcbf"], [0.6, "#d6c6d3"], [1, "#a3aecb"]], hills: "#b4b2cf", far: "#8c8db1", near: "#55597e", leftTo: 110, rightFrom: 280, wall: ["#efe1d6", "#dcc7bb"], frame: "#f8f1e8", jetty: true },
      { hz: 210, sunX: 280, sunUp: 13, sky: [[0, "#b9c9d8"], [0.55, "#f2dcc0"], [1, "#fcd49f"]], water: [[0, "#f9d7a8"], [0.55, "#d9c7bd"], [1, "#9fb0c4"]], hills: "#a9b0c4", far: "#7f8ca6", near: "#465a6c", leftTo: 160, rightFrom: 320, wall: ["#f4e6d6", "#e5d0bb"], frame: "#fcf6ee" },
    ][variant];
    let s = lakeView(r, id, V);
    // the room
    const openings = [
      "M46,64 V262 H354 V64 Z",
      "M84,262 V150 A116,116 0 0 1 316,150 V262 Z",
      "M26,92 V258 H374 V92 Z",
    ][variant];
    s += `<defs>${lin(id + "wl", [[0, V.wall[0]], [1, V.wall[1]]], 1, 0.4)}${lin(id + "lt", [[0, "#fff6e6", 0.55], [1, "#fff6e6", 0]], 0.4, 1)}</defs>`;
    s += `<path fill-rule="evenodd" fill="url(#${id}wl)" d="M-2,-2 H${W + 2} V${H + 2} H-2 Z ${openings}"/>`;
    if (variant === 0) {
      s += `<g fill="none" stroke="${V.frame}" stroke-linejoin="round"><path d="${openings}" stroke-width="7"/><line x1="200" y1="64" x2="200" y2="262" stroke-width="6"/><line x1="46" y1="148" x2="354" y2="148" stroke-width="4"/></g>`;
      s += `<polygon points="46,262 354,262 400,300 0,300" fill="url(#${id}lt)" opacity=".5"/>`;
    } else if (variant === 1) {
      s += `<g fill="none" stroke="${V.frame}"><path d="${openings}" stroke-width="7"/><line x1="200" y1="34" x2="200" y2="262" stroke-width="5"/><line x1="84" y1="170" x2="316" y2="170" stroke-width="4"/><path d="M142,170 A58,58 0 0 1 258,170" stroke-width="3"/></g>`;
      s += `<path d="M328,-2 C322,60 344,150 334,302 L402,302 L402,-2 Z" fill="#f6ece1" opacity=".92"/><path d="M342,-2 C340,80 356,170 352,302" stroke="#e7d8c8" stroke-width="2" fill="none"/><path d="M362,-2 C366,90 370,180 372,302" stroke="#e7d8c8" stroke-width="2" fill="none"/>`;
    } else {
      s += `<g fill="none" stroke="${V.frame}"><path d="${openings}" stroke-width="7"/><line x1="142" y1="92" x2="142" y2="258" stroke-width="5"/><line x1="258" y1="92" x2="258" y2="258" stroke-width="5"/></g>`;
    }
    const sillY = variant === 2 ? 258 : 262;
    s += `<rect x="${variant === 2 ? 14 : 32}" y="${sillY}" width="${variant === 2 ? 372 : 336}" height="9" rx="2" fill="${V.frame}"/><rect x="${variant === 2 ? 18 : 36}" y="${sillY + 9}" width="${variant === 2 ? 364 : 328}" height="4" fill="#000" opacity=".06"/>`;
    s += variant === 1 ? sprig(110, sillY) : variant === 0 ? sprig(318, sillY) : `<g transform="translate(70 ${sillY})"><rect x="-9" y="-12" width="18" height="12" rx="3" fill="#e9dfd4"/><path d="M9,-9 q6,0 6,4 q0,4 -6,4" fill="none" stroke="#e9dfd4" stroke-width="2"/><path class="steam" d="M-2,-16 q-4,-6 0,-12 q4,-6 0,-12" fill="none" stroke="#fff" stroke-width="1.2" opacity=".55" stroke-linecap="round"/></g>`;
    return s;
  }

  // ======================================================================
  // DAY — riverside cities in gentle perspective
  // ======================================================================
  function city(seed, C) {
    const r = rng(seed), id = uid();
    const f = C.f || 230, cx = C.cx || 200, cy = C.hz || 168, cam = C.cam || 9;
    const pr = (X, Y, Z) => [cx + (f * X) / Z, cy - (f * (Y - cam)) / Z];
    const poly = (pts, fill, extra = "") => `<polygon points="${P(pts.map((p) => pr(p[0], p[1], p[2])))}" fill="${fill}"${extra}/>`;
    const haze = (c, z) => mix(c, C.haze, Math.min(1, Math.max(0, (z - 14) / 320)) * 0.82);
    const Rw = C.river, B = C.bank, Q = C.quay, ZN = 4, ZF = C.far || 430;
    let s = `<defs>${lin(id + "k", C.sky)}${lin(id + "w", C.water)}${blur(id + "b", 6)}</defs>`;
    s += `<rect width="${W}" height="${H}" fill="url(#${id}k)"/>`;
    for (let i = 0; i < 4; i++) s += `<ellipse class="drift" cx="${n1(r() * W)}" cy="${n1(36 + r() * 80)}" rx="${n1(40 + r() * 60)}" ry="${n1(5 + r() * 6)}" fill="#fff" opacity=".5" filter="url(#${id}b)"/>`;
    s += C.backdrop(r, { cx, cy, haze: C.haze, mix });
    s += `<rect y="${cy - 0.5}" width="${W}" height="${H - cy}" fill="url(#${id}w)"/>`;
    for (let i = 0; i < 46; i++) {
      const z = 10 + Math.pow(r(), 1.6) * 260, X = (r() - 0.5) * 2 * Rw * 0.92, [x, y] = pr(X, 0, z), w = (f * (1.5 + r() * 4)) / z;
      s += `<line x1="${n1(x - w / 2)}" y1="${n1(y)}" x2="${n1(x + w / 2)}" y2="${n1(y)}" stroke="${C.glint}" stroke-width="${z < 40 ? 1 : 0.6}" opacity="${(0.25 + r() * 0.35).toFixed(2)}"/>`;
    }
    for (const sd of [-1, 1]) {
      if (B > Rw) s += poly([[sd * Rw, Q, ZN], [sd * Rw, Q, ZF], [sd * B, Q, ZF], [sd * B, Q, ZN]], C.quayTop);
      s += poly([[sd * Rw, 0, ZN], [sd * Rw, 0, ZF], [sd * Rw, Q, ZF], [sd * Rw, Q, ZN]], C.quayWall);
    }
    const items = [];
    function building(sd, z0, z1, h) {
      const X = sd * B, back = sd * 16, o = [];
      const base = Q, d = z1 - z0, mid = (z0 + z1) / 2;
      const pal = C.facades[Math.floor(r() * C.facades.length)];
      const sh = sd > 0 ? C.shade : 0;
      const fc = haze(mix(pal, "#40384f", sh), z0), ec = haze(mix(pal, "#40384f", sh + 0.2), z0);
      const ppm = f / z0; // pixels per metre at the near end
      o.push(poly([[X, base, z0], [X + back, base, z0], [X + back, h, z0], [X, h, z0]], ec));
      let face;
      if (C.roof === "gable") {
        const right = [];
        if (r() < 0.6) {
          for (let j = 0; j < 3; j++) { const zr = mid + d / 2 - (j + 1) * d * 0.12; right.push([zr, h + j * 1.5], [zr, h + (j + 1) * 1.5]); }
        } else right.push([mid + d * 0.32, h + 1.2], [mid + d * 0.18, h + 3.2], [mid + d * 0.1, h + 4.6]);
        const left = right.map(([z, y]) => [2 * mid - z, y]).reverse();
        face = [[z0, base], [z1, base], [z1, h], ...right, ...left, [z0, h]].map(([z, y]) => [X, y, z]);
      } else face = [[X, base, z0], [X, base, z1], [X, h, z1], [X, h, z0]];
      o.push(poly(face, fc));
      if (ppm > 0.9) {
        o.push(poly([[X, base, z0], [X, base, z1], [X, base + C.ground - 0.5, z1], [X, base + C.ground - 0.5, z0]], haze(mix(pal, "#40384f", 0.18 + sh), z0)));
        if (C.awnings && r() < 0.55) { const ac = haze(C.awnings[Math.floor(r() * C.awnings.length)], z0); o.push(poly([[X, base + C.ground - 1.2, z0 + 0.6], [X, base + C.ground - 1.2, z1 - 0.6], [X - sd * 1.2, base + C.ground - 2, z1 - 0.6], [X - sd * 1.2, base + C.ground - 2, z0 + 0.6]], ac)); }
        const n = Math.max(2, Math.round(d / C.bay)), bay = d / n, hw = C.winW / 2;
        const wc = haze(C.win, z0), fr = C.frame && haze(C.frame, z0), sc = C.shutters && haze(C.shutters, z0);
        let fi = 0;
        for (let y = base + C.ground; y + C.winH < h - 0.6; y += C.floor, fi++) {
          if (C.balcony && (fi === 1 || fi === 4)) o.push(poly([[X, y - 0.2, z0 + 0.2], [X, y - 0.2, z1 - 0.2], [X, y + 0.45, z1 - 0.2], [X, y + 0.45, z0 + 0.2]], haze(C.balcony, z0), ` opacity=".75"`));
          if (ppm * C.winH < 1.4) continue;
          for (let c = 0; c < n; c++) {
            const zc = z0 + bay * (c + 0.5);
            if (fr) o.push(poly([[X, y - 0.18, zc - hw - 0.18], [X, y - 0.18, zc + hw + 0.18], [X, y + C.winH + 0.18, zc + hw + 0.18], [X, y + C.winH + 0.18, zc - hw - 0.18]], fr));
            o.push(poly([[X, y, zc - hw], [X, y, zc + hw], [X, y + C.winH, zc + hw], [X, y + C.winH, zc - hw]], wc));
            if (sc && ppm > 2.2) {
              o.push(poly([[X, y, zc - hw - 0.55], [X, y, zc - hw - 0.05], [X, y + C.winH, zc - hw - 0.05], [X, y + C.winH, zc - hw - 0.55]], sc));
              o.push(poly([[X, y, zc + hw + 0.05], [X, y, zc + hw + 0.55], [X, y + C.winH, zc + hw + 0.55], [X, y + C.winH, zc + hw + 0.05]], sc));
            }
          }
        }
      }
      if (C.roof === "mansard") {
        const rc = haze(C.roofc, z0), top = h + 3.6, inX = X + sd * 2.2;
        o.push(poly([[X, h, z0], [inX, top, z0], [X + back, top, z0], [X + back, h, z0]], haze(mix(C.roofc, "#40384f", 0.18), z0)));
        o.push(poly([[X, h, z0], [X, h, z1], [inX, top, z1], [inX, top, z0]], rc));
        o.push(poly([[X - sd * 0.25, h - 0.45, z0], [X - sd * 0.25, h - 0.45, z1], [X - sd * 0.25, h, z1], [X - sd * 0.25, h, z0]], haze(C.cornice, z0)));
        if (ppm > 1.6) {
          const n = Math.max(2, Math.round(d / C.bay));
          for (let c = 0; c < n; c++) { const zc = z0 + (d / n) * (c + 0.5), dx = X + sd * 0.9; o.push(poly([[dx, h + 0.5, zc - 0.65], [dx, h + 0.5, zc + 0.65], [dx, h + 2.5, zc + 0.65], [dx, h + 2.5, zc - 0.65]], haze(C.dormer, z0))); o.push(poly([[dx, h + 0.8, zc - 0.4], [dx, h + 0.8, zc + 0.4], [dx, h + 2.1, zc + 0.4], [dx, h + 2.1, zc - 0.4]], haze(C.win, z0))); }
        }
        const ch = 1 + Math.floor(r() * 2);
        for (let k = 0; k < ch; k++) { const zc = z0 + d * (0.2 + r() * 0.6), cxX = X + sd * (3 + r() * 4); o.push(poly([[cxX, top - 0.2, zc - 0.7], [cxX, top - 0.2, zc + 0.7], [cxX, top + 1.6, zc + 0.7], [cxX, top + 1.6, zc - 0.7]], haze(C.chimney, z0))); }
      } else if (C.roof === "eave") {
        const ox = X - sd * 1.4;
        o.push(poly([[ox, h, z0 - 0.4], [ox, h, z1 + 0.4], [X, h, z1 + 0.4], [X, h, z0 - 0.4]], haze(C.eaveUnder, z0)));
        o.push(poly([[ox, h, z0 - 0.4], [ox, h, z1 + 0.4], [ox, h + 0.55, z1 + 0.4], [ox, h + 0.55, z0 - 0.4]], haze(C.roofc, z0)));
        if (r() < 0.25 && ppm > 1.2) o.push(poly([[X, h - 2.6, z0 + 0.4], [X, h - 2.6, z1 - 0.4], [X, h - 0.3, z1 - 0.4], [X, h - 0.3, z0 + 0.4]], haze(mix(pal, "#40384f", 0.35), z0)));
      } else {
        o.push(poly([[X - sd * 0.05, h - 0.3, z0], [X - sd * 0.05, h - 0.3, z1], [X - sd * 0.05, h, z1], [X - sd * 0.05, h, z0]], haze("#efe7da", z0), ` opacity=".6"`));
      }
      return o.join("");
    }
    for (const sd of [-1, 1]) {
      let z = ZN - 1;
      while (z < ZF) {
        const d = C.depth[0] + r() * (C.depth[1] - C.depth[0]), h = C.height[0] + r() * (C.height[1] - C.height[0]);
        items.push({ z, svg: building(sd, z, z + d, h) });
        z += d + (r() < (C.gaps || 0) ? 6 : 0);
      }
    }
    if (C.bridge) items.push({ z: C.bridge.z, svg: C.bridge.draw(r, pr, { Rw, haze, mix }) });
    items.sort((a, b) => b.z - a.z);
    s += items.map((i) => i.svg).join("");
    if (C.trees) {
      const tr = [];
      for (const sd of [-1, 1]) for (let z = 7 + r() * 4; z < 260; z += 8 + r() * 3) tr.push({ sd, z });
      tr.sort((a, b) => b.z - a.z);
      for (const { sd, z } of tr) {
        const X = sd * (Rw + (B - Rw) * 0.45), [tx, ty] = pr(X, Q, z), [, ct] = pr(X, Q + 6.5, z), rr = (f * 3.1) / z;
        s += `<line x1="${n1(tx)}" y1="${n1(ty)}" x2="${n1(tx)}" y2="${n1(ct)}" stroke="${haze("#6b6157", z)}" stroke-width="${n1(Math.max(0.5, (f * 0.35) / z))}"/>`;
        s += `<ellipse cx="${n1(tx)}" cy="${n1(ct)}" rx="${n1(rr * 1.05)}" ry="${n1(rr * 0.9)}" fill="${haze(C.trees[1], z)}"/>`;
        s += `<ellipse cx="${n1(tx - sd * rr * 0.18)}" cy="${n1(ct - rr * 0.2)}" rx="${n1(rr * 0.75)}" ry="${n1(rr * 0.62)}" fill="${haze(C.trees[0], z)}"/>`;
      }
    }
    if (C.boats) for (const b of C.boats) {
      const { X, z0, z1, hull, cabin } = b, w = 2.2, hh = 0.8;
      s += poly([[X - w, hh, z0], [X + w, hh, z0], [X + w, hh, z1], [X - w, hh, z1]], haze(mix(hull, "#ffffff", 0.35), z0));
      s += poly([[X - w, 0, z0], [X + w, 0, z0], [X + w, hh, z0], [X - w, hh, z0]], haze(mix(hull, "#000000", 0.15), z0));
      s += poly([[X + w * Math.sign(-X || 1), 0, z0], [X + w * Math.sign(-X || 1), 0, z1], [X + w * Math.sign(-X || 1), hh, z1], [X + w * Math.sign(-X || 1), hh, z0]], haze(hull, z0));
      if (cabin) { const cz0 = z0 + (z1 - z0) * 0.35, cz1 = z0 + (z1 - z0) * 0.75, sx = X + (w - 0.8) * Math.sign(-X || 1); s += poly([[sx, hh, cz0], [sx, hh, cz1], [sx, hh + 1.4, cz1], [sx, hh + 1.4, cz0]], haze(cabin, cz0)); s += poly([[X - w + 0.8, hh, cz0], [X + w - 0.8, hh, cz0], [X + w - 0.8, hh + 1.4, cz0], [X - w + 0.8, hh + 1.4, cz0]], haze(mix(cabin, "#000000", 0.12), cz0)); }
    }
    return s;
  }

  const PARIS = {
    river: 15, bank: 25, quay: 2.2, cam: 9, hz: 166, cx: 200,
    depth: [12, 18], height: [17, 21.5], floor: 3.1, ground: 4.4, winH: 2, winW: 1.15, bay: 3, roof: "mansard", gaps: 0.12,
    facades: ["#efe4cf", "#eadcc4", "#f3e9d8", "#e6d7bd", "#efe0c8"], win: "#8893a2", balcony: "#424653", roofc: "#929eae", dormer: "#b3bcc8",
    cornice: "#faf3e6", chimney: "#c59c86", awnings: ["#9c5b4f", "#4f6a63", "#6d5a7b", "#b07a54"], shade: 0.1,
    trees: ["#a7b894", "#7f9576"], quayTop: "#e4d7c2", quayWall: "#cfbea3", haze: "#ece8e0", glint: "#f6f2ea",
    sky: [[0, "#b6cde0"], [0.55, "#e0e5e5"], [1, "#f3e4d0"]], water: [[0, "#d9ddd8"], [1, "#8ea7ad"]],
    boats: [{ X: -8, z0: 34, z1: 58, hull: "#55665f", cabin: "#efe6d6" }],
    backdrop: (r, { cx, cy, haze }) => {
      let s = "";
      for (let x = cx - 70; x < cx + 70; x += 3 + r() * 5) s += `<rect x="${n1(x)}" y="${n1(cy - 3 - r() * 5)}" width="${n1(4 + r() * 5)}" height="10" fill="${haze}" opacity=".9"/>`;
      const tx = cx + 22, th = 56, tw = th * 0.32, b = cy - 1;
      const pt = (u, v) => `${n1(tx + (u - 50) * (tw / 34))},${n1(b - th + (v * th) / 100)}`;
      s += `<path fill="#b4bfcc" opacity=".75" d="M${pt(50, -6)} L${pt(51, 8)} L${pt(52.6, 30)} L${pt(56, 50)} L${pt(60, 62)} L${pt(67, 82)} L${pt(72, 100)} L${pt(62, 100)} Q${pt(50, 82)} ${pt(38, 100)} L${pt(28, 100)} L${pt(33, 82)} L${pt(40, 62)} L${pt(44, 50)} L${pt(47.4, 30)} L${pt(49, 8)} Z"/>`;
      return s;
    },
  };
  const FLORENCE = {
    river: 30, bank: 30, quay: 0.8, cam: 8, hz: 170, cx: 200,
    depth: [7, 13], height: [12, 19], floor: 3.4, ground: 3.6, winH: 1.9, winW: 1, bay: 2.9, roof: "eave", gaps: 0.05,
    facades: ["#e5b77c", "#dca475", "#eed5aa", "#e5b19a", "#d79268", "#ebc792", "#e9cba9"], win: "#5f5b5e", shutters: "#869a7a",
    roofc: "#b7693f", eaveUnder: "#74513f", shade: 0.12, quayWall: "#c9b38f", haze: "#efe3cf", glint: "#f7efdd",
    sky: [[0, "#c2d5e3"], [0.6, "#eee3d1"], [1, "#f7dcba"]], water: [[0, "#d3d3b8"], [1, "#7e9481"]],
    backdrop: (r, { cx, cy, haze, mix }) => {
      const hill = ridge(r, cy - 9, 22, 0.5, 6, cy - 32);
      let s = `<path d="${hill.d}" fill="${mix("#a9b496", haze, 0.45)}"/>`;
      for (let i = 0; i < 9; i++) { const x = cx - 150 + r() * 300, y = hill.at(x); s += `<ellipse cx="${n1(x)}" cy="${n1(y - 5)}" rx="1.6" ry="6" fill="${mix("#5d6e58", haze, 0.45)}"/>`; }
      const dx = cx - 14, b = cy - 3, dc = mix("#c98e6f", haze, 0.35), cr = mix("#ecdcc2", haze, 0.35);
      s += `<rect x="${dx - 12}" y="${b - 14}" width="24" height="14" fill="${cr}"/>`;
      s += `<path d="M${dx - 11},${b - 14} C${dx - 11},${b - 30} ${dx - 3},${b - 35} ${dx},${b - 36} C${dx + 3},${b - 35} ${dx + 11},${b - 30} ${dx + 11},${b - 14} Z" fill="${dc}"/>`;
      s += `<g stroke="${cr}" stroke-width=".7" fill="none"><path d="M${dx - 5},${b - 14} C${dx - 5},${b - 27} ${dx - 1},${b - 33} ${dx},${b - 36}"/><path d="M${dx + 5},${b - 14} C${dx + 5},${b - 27} ${dx + 1},${b - 33} ${dx},${b - 36}"/></g>`;
      s += `<rect x="${dx - 1.6}" y="${b - 41}" width="3.2" height="5" fill="${cr}"/><rect x="${dx + 18}" y="${b - 40}" width="6" height="40" fill="${cr}"/><rect x="${dx + 18}" y="${b - 40}" width="6" height="3" fill="${dc}"/>`;
      return s;
    },
    bridge: {
      z: 120,
      draw: (r, pr, { Rw, haze, mix }) => {
        const z = 120, [x0, y0] = pr(-Rw - 3, 0, z), [x1, yd] = pr(Rw + 3, 7, z), u = (x1 - x0) / (2 * Rw + 6);
        let s = `<rect x="${n1(x0)}" y="${n1(yd)}" width="${n1(x1 - x0)}" height="${n1(y0 - yd)}" fill="${haze("#d8b98c", z)}"/>`;
        for (const c of [-0.62, 0, 0.62]) { const [ax] = pr(c * Rw, 0, z), aw = Rw * 0.26 * u; s += `<path d="M${n1(ax - aw)},${n1(y0)} Q${n1(ax)},${n1(y0 - 9.5 * u)} ${n1(ax + aw)},${n1(y0)} Z" fill="${haze("#6f7c6c", z)}"/>`; }
        let X = -Rw - 3;
        while (X < Rw + 3) {
          const w = 2.4 + r() * 2.6, hh = 3.2 + r() * 3.4, [sx, sy] = pr(X, 7 + hh, z), c = haze(["#e5b77c", "#d9a172", "#eccf9f", "#d48d63"][Math.floor(r() * 4)], z);
          s += `<rect x="${n1(sx)}" y="${n1(sy)}" width="${n1(Math.min(w, Rw + 3 - X) * u + 0.3)}" height="${n1(hh * u + 0.3)}" fill="${c}"/>`;
          if (r() < 0.7) s += `<rect x="${n1(sx + w * u * 0.3)}" y="${n1(sy + hh * u * 0.3)}" width="${n1(w * u * 0.3)}" height="${n1(hh * u * 0.3)}" fill="${haze("#5f5b5e", z)}"/>`;
          if (r() < 0.4) s += `<rect x="${n1(sx)}" y="${n1(yd)}" width="${n1(w * u)}" height="${n1(1.6 * u)}" fill="${haze("#8e6a52", z)}"/>`;
          X += w;
        }
        const [vx0, vy] = pr(-Rw - 3, 14.5, z), [vx1] = pr(Rw * 0.1, 14.5, z);
        s += `<rect x="${n1(vx0)}" y="${n1(vy)}" width="${n1(vx1 - vx0)}" height="${n1(2.2 * u)}" fill="${haze("#e2b276", z)}"/>`;
        s += `<rect x="${n1(x0)}" y="${n1(y0)}" width="${n1(x1 - x0)}" height="${n1(3 * u)}" fill="${haze("#5f6d61", z)}" opacity=".35"/>`;
        return s;
      },
    },
  };
  const CANAL = {
    river: 9, bank: 17, quay: 1.2, cam: 6, hz: 170, cx: 200,
    depth: [5, 8], height: [11, 16], floor: 2.9, ground: 3.2, winH: 1.7, winW: 1.1, bay: 2.2, roof: "gable", gaps: 0.04,
    facades: ["#8c4f3c", "#6f4237", "#a1634a", "#5d4943", "#b98063", "#e7ddcc", "#7d5546"], win: "#3f3d44", frame: "#f3eee4", shade: 0.08,
    trees: ["#a5b693", "#7d9273"], quayTop: "#cfc4b3", quayWall: "#77665c", haze: "#e8e6e0", glint: "#f2f0ea",
    sky: [[0, "#bccfdc"], [0.6, "#e3e6e3"], [1, "#efe3d2"]], water: [[0, "#cfd5cf"], [1, "#6b807e"]],
    boats: [{ X: -7.4, z0: 16, z1: 26, hull: "#3e4a52", cabin: null }, { X: 7.2, z0: 30, z1: 44, hull: "#5a3f3a", cabin: "#e7ddcc" }, { X: -7.4, z0: 60, z1: 70, hull: "#36504a", cabin: null }],
    backdrop: (r, { cx, cy, haze, mix }) => {
      let s = "";
      for (let x = cx - 60; x < cx + 60; x += 4 + r() * 5) s += `<rect x="${n1(x)}" y="${n1(cy - 4 - r() * 5)}" width="${n1(5 + r() * 4)}" height="10" fill="${mix("#b5a79a", haze, 0.6)}"/>`;
      const sx = cx - 8, b = cy - 4, c = mix("#7e8a8e", haze, 0.5);
      s += `<rect x="${sx - 4}" y="${b - 24}" width="8" height="24" fill="${mix("#a78f7c", haze, 0.55)}"/><rect x="${sx - 3}" y="${b - 32}" width="6" height="8" fill="${c}"/><path d="M${sx - 2.4},${b - 32} L${sx},${b - 50} L${sx + 2.4},${b - 32} Z" fill="${c}"/>`;
      return s;
    },
  };

  // ======================================================================
  const SCENES = {
    night: [
      { id: "forest", name: "Forest floor", ink: "light", top: "#14173a", draw: () => nightForest(11) },
      { id: "peaks", name: "Mountain night", ink: "light", top: "#10142f", draw: () => nightPeaks(7) },
      { id: "stilllake", name: "Still lake", ink: "light", top: "#0f1331", draw: () => nightLake(5) },
    ],
    morning: [
      { id: "window", name: "Lake at sunrise", ink: "dark", top: "#f3e2d2", draw: () => morningWindow(21, 0) },
      { id: "arch", name: "Arched window", ink: "dark", top: "#efe1d6", draw: () => morningWindow(33, 1) },
      { id: "wide", name: "Morning shore", ink: "dark", top: "#f4e6d6", draw: () => morningWindow(48, 2) },
    ],
    day: [
      { id: "paris", name: "The Seine", ink: "dark", top: "#b6cde0", draw: () => city(3, PARIS) },
      { id: "florence", name: "The Arno", ink: "dark", top: "#c2d5e3", draw: () => city(9, FLORENCE) },
      { id: "canal", name: "Canal houses", ink: "dark", top: "#bccfdc", draw: () => city(15, CANAL) },
    ],
  };

  // Dark falls earlier in winter: approximate local dusk for mid-latitude Europe.
  function moment(now = new Date()) {
    const h = now.getHours() + now.getMinutes() / 60;
    const doy = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5);
    const dusk = 19.3 + 2.6 * Math.cos((2 * Math.PI * (doy - 172)) / 365);
    if (h >= dusk || h < 5) return "night";
    if (h < 12) return "morning";
    return "day";
  }

  const cache = new Map();
  const key = (b) => `nocturne.scene.${b}`;
  const picked = {};
  function current() {
    const b = moment();
    if (picked[b] == null) {
      let i = 0;
      try { i = (Number(localStorage.getItem(key(b))) + 1) % SCENES[b].length || 0; localStorage.setItem(key(b), i); } catch {}
      picked[b] = Number.isFinite(i) ? i : 0;
    }
    return SCENES[b][picked[b]];
  }
  function next() {
    const b = moment();
    current();
    picked[b] = (picked[b] + 1) % SCENES[b].length;
    try { localStorage.setItem(key(b), picked[b]); } catch {}
    return SCENES[b][picked[b]];
  }
  function svg(sc, cls = "scene") {
    if (!cache.has(sc.id)) cache.set(sc.id, sc.draw());
    return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" role="img" aria-label="${sc.name}">${cache.get(sc.id)}</svg>`;
  }
  window.NocturneScenes = { current, next, svg, moment, all: SCENES };
})();
