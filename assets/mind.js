/* Vynka mind script
   Decoration only: every page is complete HTML without it, and nothing here is needed to read or use the site.
   Draws the living AI orb in the home hero: a globe of voice rings and neural nodes that listens (cyan), thinks (aqua pulses)
   and speaks (mint rings) in step with the example call. It is an illustration, not a live call.
   It pauses when it is off screen or the tab is hidden, drops detail on slow devices and shows one still frame for visitors who prefer less motion. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var cv = doc.querySelector('canvas.mind-cv');
  if (!cv || !cv.getContext) { return; }
  var host = cv.parentNode;
  var phaseEl = host.querySelector('.mind-phase');
  var ctx = cv.getContext('2d');
  if (!ctx) { return; }

  var mm = window.matchMedia ? window.matchMedia.bind(window) : null;
  var reduce = !!(mm && mm('(prefers-reduced-motion: reduce)').matches);
  var coarse = !!(mm && mm('(pointer: coarse)').matches);
  var canHover = !!(mm && mm('(hover: hover)').matches);
  var TAU = Math.PI * 2, PI = Math.PI;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  var seed = 90210;
  function rnd() {
    seed = (seed + 0x6D2B79F5) >>> 0;
    var t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /* the logo's colours: cyan, aqua, mint, pale lime. Hues: 0 the caller (cyan), 1 thinking (ice aqua), 2 the agent (mint) */
  var C_CYAN = [2, 187, 215], C_AQUA = [20, 233, 228], C_MINT = [99, 222, 178], C_LIME = [205, 249, 194], C_ICE = [214, 252, 250];
  var HUES = [[34, 200, 235], [150, 250, 240], [124, 242, 190]];
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a.toFixed(3) + ')'; }
  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

  /* soft glow dots, drawn once and stamped many times */
  var sprites = [];
  function makeSprite(c) {
    var s = doc.createElement('canvas');
    s.width = s.height = 64;
    var g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.15, rgba(c, 0.95));
    gr.addColorStop(0.45, rgba(c, 0.26));
    gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return s;
  }

  /* ------------------------------------------------------------------ detail levels */
  /* dpr is the sharpest the canvas is drawn at. Phones and slow machines get softer, cheaper pictures: the lines are glowing and thin, so it hardly shows */
  var TIERS = [
    { rings: 26, seg: 96, nodes: 150, k: 3, pulses: 64, parts: 36, fps: 60, dpr: 2, limit: 7 },
    { rings: 18, seg: 72, nodes: 96, k: 3, pulses: 40, parts: 24, fps: 40, dpr: 1.25, limit: 9 },
    { rings: 13, seg: 56, nodes: 64, k: 3, pulses: 26, parts: 14, fps: 20, dpr: 1, limit: 99 }
  ];
  var tier = (coarse || window.innerWidth < 560) ? 1 : 0;
  var NB = 7;                         /* depth buckets: faint at the back, bright at the front */
  var ALPHA_B = [0.07, 0.11, 0.17, 0.26, 0.38, 0.52, 0.66];
  var WIDTH_B = [0.6, 0.65, 0.75, 0.85, 1.0, 1.15, 1.3];

  var G = null;
  function build() {
    var T = TIERS[tier], Nr = T.rings, Ns = T.seg, N = T.nodes, i, j, k, a;
    G = { Nr: Nr, Ns: Ns, N: N, T: T };
    G.phi = new Float32Array(Nr); G.cphi = new Float32Array(Nr); G.sphi = new Float32Array(Nr);
    for (k = 0; k < Nr; k++) {
      a = -PI / 2 + (k + 1) / (Nr + 1) * PI;
      G.phi[k] = a; G.cphi[k] = Math.cos(a); G.sphi[k] = Math.sin(a);
    }
    G.th = new Float32Array(Ns + 1); G.cth = new Float32Array(Ns + 1); G.sth = new Float32Array(Ns + 1);
    for (j = 0; j <= Ns; j++) { a = j / Ns * TAU; G.th[j] = a; G.cth[j] = Math.cos(a); G.sth[j] = Math.sin(a); }
    G.px = new Float32Array(Nr * (Ns + 1)); G.py = new Float32Array(Nr * (Ns + 1)); G.bk = new Uint8Array(Nr * (Ns + 1));

    /* neural nodes on a Fibonacci sphere */
    G.nx = new Float32Array(N); G.ny = new Float32Array(N); G.nz = new Float32Array(N);
    G.ne = new Float32Array(N); G.nh = new Uint8Array(N);
    G.sx = new Float32Array(N); G.sy = new Float32Array(N); G.sz = new Float32Array(N);
    var ga = PI * (3 - Math.sqrt(5));
    for (i = 0; i < N; i++) {
      var y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(Math.max(0, 1 - y * y)), b = i * ga;
      G.nx[i] = r * Math.cos(b); G.ny[i] = y; G.nz[i] = r * Math.sin(b);
    }
    /* each node links to its nearest neighbours: these are the synapses the pulses travel along */
    var ea = [], eb = [], seen = {}, adj = [];
    for (i = 0; i < N; i++) { adj.push([]); }
    for (i = 0; i < N; i++) {
      var best = [];
      for (j = 0; j < N; j++) {
        if (j === i) { continue; }
        best.push([G.nx[i] * G.nx[j] + G.ny[i] * G.ny[j] + G.nz[i] * G.nz[j], j]);
      }
      best.sort(function (p, q) { return q[0] - p[0]; });
      for (k = 0; k < T.k; k++) {
        j = best[k][1];
        var key = i < j ? i * N + j : j * N + i;
        if (seen[key]) { continue; }
        seen[key] = 1;
        adj[i].push(ea.length); adj[j].push(ea.length);
        ea.push(i); eb.push(j);
      }
    }
    var E = ea.length;
    G.E = E; G.ea = ea; G.eb = eb; G.adj = adj;
    G.elen = new Float32Array(E);
    G.arc = new Float32Array(E * 7 * 3);
    G.ax = new Float32Array(E * 7); G.ay = new Float32Array(E * 7); G.az = new Float32Array(E * 7);
    for (var e = 0; e < E; e++) {
      var p = ea[e], q = eb[e], dot = clamp(G.nx[p] * G.nx[q] + G.ny[p] * G.ny[q] + G.nz[p] * G.nz[q], -1, 1);
      G.elen[e] = Math.acos(dot);
      for (var s = 0; s < 7; s++) {
        var u = s / 6, vx = lerp(G.nx[p], G.nx[q], u), vy = lerp(G.ny[p], G.ny[q], u), vz = lerp(G.nz[p], G.nz[q], u);
        var l = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1, lift = 1 + 0.16 * Math.sin(PI * u) * G.elen[e];
        G.arc[(e * 7 + s) * 3] = vx / l * lift; G.arc[(e * 7 + s) * 3 + 1] = vy / l * lift; G.arc[(e * 7 + s) * 3 + 2] = vz / l * lift;
      }
    }
    pulses = []; parts = []; waves = waves || [];
  }

  /* ------------------------------------------------------------------ live things: pulses on the synapses, inbound voice particles, ripple rings */
  var pulses = [], parts = [], waves = [];
  function spawnPulse(e, dir, hue, str) {
    if (pulses.length >= G.T.pulses) { return; }
    pulses.push({ e: e, u: dir > 0 ? 0 : 1, dir: dir, hue: hue, str: str, sp: 1 / (170 + G.elen[e] * 520) });
  }
  function fire(i, hue, str) {
    G.ne[i] = 1; G.nh[i] = hue;
    if (str < 0.22) { return; }
    var a = G.adj[i];
    for (var q = 0; q < a.length; q++) {
      var e = a[q], fwd = G.ea[e] === i, other = fwd ? G.eb[e] : G.ea[e];
      if (G.ne[other] > 0.45 || rnd() > str) { continue; }
      spawnPulse(e, fwd ? 1 : -1, hue, str * 0.74);
    }
  }
  function randomFront() {
    for (var n = 0; n < 12; n++) {
      var i = Math.floor(rnd() * G.N);
      if (G.sz[i] > -0.1) { return i; }
    }
    return Math.floor(rnd() * G.N);
  }
  function spawnWave(hue, lvl) {
    if (waves.length > 7) { waves.shift(); }
    waves.push({ t0: now, hue: hue, lvl: lvl });
  }
  function spawnPart() {
    if (parts.length >= G.T.parts) { return; }
    var a = rnd() * TAU;
    parts.push({ a: a, d0: R * (2.0 + rnd() * 0.9), t0: now, dur: 620 + rnd() * 380, spin: (rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 0.9) });
  }

  /* ------------------------------------------------------------------ the example call, read from motion.js */
  var call = null;
  function phaseAt(t) {
    var c = call;
    if (!c) { return { k: 'idle' }; }
    var seg = c.seg, n = seg.length, i;
    for (i = 0; i < n; i++) {
      if (t >= seg[i].start && t < seg[i].end) { return { k: c.who[i] === 0 ? 'agent' : 'caller', i: i, f: (t - seg[i].start) / (seg[i].end - seg[i].start) }; }
    }
    if (t < seg[0].start) { return { k: 'think', i: -1 }; }
    if (t >= c.speechEnd) { return { k: 'done' }; }
    for (i = 0; i < n - 1; i++) {
      if (t >= seg[i].end && t < seg[i + 1].start) { return { k: c.who[i + 1] === 0 ? 'think' : 'wait', i: i }; }
    }
    return { k: 'idle' };
  }
  var LABEL = { agent: 'Speaking', caller: 'Listening', wait: 'Listening', think: 'Thinking', done: 'Summary ready', idle: '' };

  /* ------------------------------------------------------------------ state */
  var W = 0, H = 0, dpr = 1, cx = 0, cy = 0, R = 60;
  var now = 0, yaw0 = 0.6, tiltX = 0, tiltY = 0, tx = 0, ty = 0, pxm = -999, pym = -999, pOn = 0, pHit = 0;
  var vA = 0, vC = 0, vT = 0, vK = 0, glowK = 0;
  var curPhase = '', wordKey = -1, nextIdle = 900, nextThink = 0, scanT = -1, introT0 = -1, introK = 0, doneBurst = false;
  var lvl = [], li;
  for (li = 0; li < 48; li++) { lvl.push(0.62 + rnd() * 0.38); }

  function layout() {
    var hr = host.getBoundingClientRect(), cr = cv.getBoundingClientRect();
    var w = Math.max(1, Math.round(cr.width)), h = Math.max(1, Math.round(cr.height));
    var d = Math.min(window.devicePixelRatio || 1, TIERS[tier].dpr);
    if (w === W && h === H && d === dpr) { return; }
    W = w; H = h; dpr = d;
    cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    cx = W / 2; cy = H / 2;
    R = Math.max(40, Math.min(hr.height * 0.44, hr.width * 0.38));
    if (!reduce) { return; }
    drawStill();
  }

  function setPhase(k) {
    if (k === curPhase) { return; }
    curPhase = k;
    host.setAttribute('data-phase', k);
    if (phaseEl) { phaseEl.textContent = LABEL[k] || ''; }
  }

  /* ------------------------------------------------------------------ one step of the simulation */
  function step(ts, dt) {
    now = ts;
    if (!call && window.vynkaCall) { call = window.vynkaCall; }
    var t = call ? call.t : -1, ph = phaseAt(t), i, k;
    introK = introT0 < 0 ? 0 : clamp((ts - introT0) / 1900, 0, 1);

    var tA = 0, tC = 0, tT = 0, wk = -1;
    if (ph.k === 'agent' || ph.k === 'caller') {
      var seg = call.seg[ph.i], nw = call.words[ph.i].length, kf = ph.f * nw, wi = Math.min(nw - 1, Math.floor(kf)), fr = kf - wi;
      var env = Math.pow(Math.sin(PI * clamp(fr, 0.02, 0.98)), 0.55) * lvl[(ph.i * 7 + wi) % lvl.length];
      wk = ph.i * 100 + wi;
      if (ph.k === 'agent') { tA = 0.38 + 0.62 * env; } else { tC = 0.38 + 0.62 * env; }
      if (wk !== wordKey) {
        wordKey = wk;
        if (ph.k === 'agent') {
          spawnWave(2, lvl[(wi * 5 + ph.i) % lvl.length]);
          if (introK > 0.3) { fire(randomFront(), 2, 0.5); }
        } else {
          spawnPart(); if (rnd() < 0.7) { spawnPart(); }
        }
      }
    } else { wordKey = -1; }
    if (ph.k === 'think') { tT = 1; }
    if (ph.k === 'done') { tA = 0.1; }
    tA += vK * 0.8;
    if (ph.k !== curPhase) {
      if (ph.k === 'think') { scanT = 0; nextThink = 0; }
      if (ph.k === 'done' && !doneBurst) {
        doneBurst = true;
        spawnWave(2, 1); spawnWave(0, 0.8);
        for (k = 0; k < 4; k++) { fire(randomFront(), 2, 0.9); }
      }
      if (ph.k !== 'done') { doneBurst = false; }
      setPhase(ph.k);
    }
    vA += (tA - vA) * (1 - Math.exp(-dt / (tA > vA ? 80 : 280)));
    vC += (tC - vC) * (1 - Math.exp(-dt / (tC > vC ? 90 : 260)));
    vT += (tT - vT) * (1 - Math.exp(-dt / (tT > vT ? 160 : 320)));
    vK *= Math.exp(-dt / 380);
    glowK += ((vA + vC * 0.8 + vT * 0.7 + 0.18) - glowK) * (1 - Math.exp(-dt / 220));

    /* thinking: a scan ring climbs the globe and cascades of pulses fan out */
    if (scanT >= 0) { scanT += dt / 780; if (scanT > 1) { scanT = -1; } }
    if (ph.k === 'think' && ts >= nextThink) { nextThink = ts + 150; fire(randomFront(), 1, 0.92); }
    /* quiet moments: now and then a node lights up, so the orb never looks frozen */
    if (ts >= nextIdle && introK > 0.5) { nextIdle = ts + 600 + rnd() * 900; fire(randomFront(), rnd() < 0.5 ? 0 : 1, 0.55); }

    /* pointer: the globe leans toward it, and nodes it touches light up */
    var gx = pOn ? tx : 0, gy = pOn ? ty : 0;
    tiltX += (gx * 0.5 - tiltX) * (1 - Math.exp(-dt / 260));
    tiltY += (gy * 0.22 - tiltY) * (1 - Math.exp(-dt / 260));
    yaw0 += dt * (0.00019 + 0.00022 * vA + 0.0001 * vT);
    if (pOn && G) {
      var hit = -1, bd = 46 * 46;
      for (i = 0; i < G.N; i++) {
        if (G.sz[i] < -0.05) { continue; }
        var dx = G.sx[i] - pxm, dy = G.sy[i] - pym, dd = dx * dx + dy * dy;
        if (dd < bd) { bd = dd; hit = i; }
      }
      if (hit >= 0 && ts - pHit > 140) { pHit = ts; fire(hit, 0, 0.5); }
    }

    /* decay */
    for (i = 0; i < G.N; i++) { var e0 = G.ne[i]; if (e0 > 0) { e0 *= Math.exp(-dt / 520); G.ne[i] = e0 < 0.012 ? 0 : e0; } }
    for (i = pulses.length - 1; i >= 0; i--) {
      var p = pulses[i];
      p.u += p.dir * p.sp * dt;
      if (p.u >= 1 || p.u <= 0) {
        var dest = p.dir > 0 ? G.eb[p.e] : G.ea[p.e];
        pulses.splice(i, 1);
        fire(dest, p.hue, p.str);
      }
    }
    for (i = parts.length - 1; i >= 0; i--) {
      var q = parts[i], f = (ts - q.t0) / q.dur;
      if (f >= 1) {
        parts.splice(i, 1);
        /* the voice reaches the orb: the nearest front node takes it in */
        var ang = q.a + q.spin * 0.9, tx2 = cx + Math.cos(ang) * R * 0.9, ty2 = cy + Math.sin(ang) * R * 0.75, bi = -1, bd2 = 1e9;
        for (k = 0; k < G.N; k++) { if (G.sz[k] < 0) { continue; } var ddx = G.sx[k] - tx2, ddy = G.sy[k] - ty2, d2 = ddx * ddx + ddy * ddy; if (d2 < bd2) { bd2 = d2; bi = k; } }
        if (bi >= 0) { fire(bi, 0, 0.8); }
      }
    }
    for (i = waves.length - 1; i >= 0; i--) { if (ts - waves[i].t0 > 1700) { waves.splice(i, 1); } }
  }

  /* ------------------------------------------------------------------ drawing */
  function wave(arc, w, back) {
    var u = (now - w.t0) / 1700, rx = R * (1.06 + 1.25 * smooth(u)), ry = rx * Math.sin(0.42 + tiltY * 0.6), a = Math.pow(1 - u, 1.7) * 0.6 * w.lvl;
    if (a < 0.01) { return; }
    ctx.globalAlpha = a;
    ctx.lineWidth = 0.5 + 1.5 * (1 - u);
    ctx.strokeStyle = rgba(HUES[w.hue], 1);
    ctx.beginPath();
    if (back) { ctx.ellipse(cx, cy, rx, ry, 0, PI, TAU); } else { ctx.ellipse(cx, cy, rx, ry, 0, 0, PI); }
    ctx.stroke();
  }

  function draw(ts) {
    var i, j, k, b;
    var yaw = yaw0 + tiltX, pitch = 0.42 + tiltY * 0.8;
    var cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), f = 3.6;
    var Nr = G.Nr, Ns = G.Ns, N = G.N, t = ts;
    var ik = smooth(introK), ia = clamp(introK * 2.2, 0, 1);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    /* glow behind everything, tinted by whoever is talking */
    var gc = mix(mix(mix(C_AQUA, HUES[0], vC), HUES[2], vA), HUES[1], vT * 0.6);
    var gR = Math.min(R * 2.5, W / 2 - 1, H / 2 - 1);
    var gr = ctx.createRadialGradient(cx, cy, R * 0.15, cx, cy, gR);
    gr.addColorStop(0, rgba(gc, (0.14 + 0.24 * glowK) * ia));
    gr.addColorStop(0.42, rgba(gc, (0.05 + 0.07 * glowK) * ia));
    gr.addColorStop(1, rgba(gc, 0));
    ctx.globalAlpha = 1;
    ctx.fillStyle = gr;
    ctx.fillRect(cx - gR, cy - gR, gR * 2, gR * 2);

    /* ripple rings that have already passed behind the orb */
    for (i = 0; i < waves.length; i++) { wave(0, waves[i], true); }

    /* rotate and project the rings of the voice globe */
    var A = vA, Cc = vC, Th = vT;
    for (k = 0; k < Nr; k++) {
      var phi = G.phi[k], cph = G.cphi[k], sph = G.sphi[k];
      var grow = ik >= 1 ? 1 : smooth(ik * 1.7 - Math.abs(sph) * 0.7);
      var base = k * (Ns + 1);
      var a1 = 2.1 * phi, a2 = 1.6 * phi, a3 = 3 * phi, a4 = 2 * phi, a5 = 5 * phi, a6 = 4 * phi, a7 = 7 * phi, a8 = 4 * phi;
      var amb = 0.5 + 0.5 * Math.cos(phi * 1.3);
      for (j = 0; j <= Ns; j++) {
        var th = G.th[j];
        var w = 1 + 0.013 * Math.sin(3 * th + t * 0.00055 + a1) + 0.009 * Math.sin(5 * th - t * 0.00041 - a2);
        if (A > 0.004) { w += A * (0.085 * Math.sin(4 * th - t * 0.0062 + a3) + 0.05 * Math.sin(7 * th + t * 0.0085 - a4) * amb); }
        if (Cc > 0.004) { w += Cc * 0.034 * Math.sin(13 * th + t * 0.011 + a5); }
        if (Th > 0.004) { w += Th * 0.03 * Math.sin(2 * th + t * 0.004 + a7); }
        w *= grow;
        var ux = cph * G.cth[j] * w, uz = cph * G.sth[j] * w, uy = sph * w;
        if (A > 0.004) { uy += A * 0.05 * Math.sin(5 * th + t * 0.005 + a6) * grow; }
        var x1 = ux * cyw + uz * syw, z1 = -ux * syw + uz * cyw;
        var y2 = uy * cp - z1 * sp, z2 = uy * sp + z1 * cp;
        var s = f / (f - z2), idx = base + j;
        G.px[idx] = cx + x1 * R * s; G.py[idx] = cy - y2 * R * s;
        G.bk[idx] = clamp(Math.floor((z2 + 1.12) / 2.24 * NB), 0, NB - 1);
      }
    }

    /* ring colour runs along the globe: cyan at the south pole, through aqua and mint, to pale lime at the top */
    var tc = function (c) { var m = mix(c, C_CYAN, 0.5 * Cc); m = mix(m, C_MINT, 0.32 * A); m = mix(m, C_ICE, 0.3 * Th); return rgba(m, 1); };
    var lg = ctx.createLinearGradient(0, cy + R * 1.1, 0, cy - R * 1.1);
    lg.addColorStop(0, tc(C_CYAN)); lg.addColorStop(0.4, tc(C_AQUA)); lg.addColorStop(0.72, tc(C_MINT)); lg.addColorStop(1, tc(C_LIME));
    ctx.strokeStyle = lg;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var boost = 1 + 0.5 * glowK;

    for (b = 0; b < NB; b++) {
      if (b === (NB >> 1) + 1) { body(ia); }
      ctx.globalAlpha = Math.min(1, ALPHA_B[b] * boost) * ia;
      ctx.lineWidth = WIDTH_B[b];
      ctx.beginPath();
      for (k = 0; k < Nr; k++) {
        var o = k * (Ns + 1), inRun = false;
        for (j = 1; j <= Ns; j++) {
          var i1 = o + j, i0 = i1 - 1;
          if (((G.bk[i0] + G.bk[i1] + 1) >> 1) === b) {
            if (!inRun) { ctx.moveTo(G.px[i0], G.py[i0]); inRun = true; }
            ctx.lineTo(G.px[i1], G.py[i1]);
          } else { inRun = false; }
        }
      }
      ctx.stroke();
    }

    /* the nodes of the mind: project them, then draw synapses, dots, glows and travelling pulses */
    for (i = 0; i < N; i++) {
      var nx = G.nx[i] * cyw + G.nz[i] * syw, nz1 = -G.nx[i] * syw + G.nz[i] * cyw;
      var ny2 = G.ny[i] * cp - nz1 * sp, nz2 = G.ny[i] * sp + nz1 * cp, ns = f / (f - nz2 * 1.02);
      G.sx[i] = cx + nx * R * 1.02 * ns; G.sy[i] = cy - ny2 * R * 1.02 * ns; G.sz[i] = nz2;
    }
    var E = G.E, ea = G.ea, eb = G.eb;
    ctx.strokeStyle = rgba(C_ICE, 1);
    ctx.lineWidth = 0.7;
    ctx.globalAlpha = 0.085 * ia * (1 + glowK * 0.8);
    ctx.beginPath();
    for (var e = 0; e < E; e++) {
      if (G.ne[ea[e]] > 0.05 || G.ne[eb[e]] > 0.05) { continue; }
      if (G.sz[ea[e]] < -0.15 && G.sz[eb[e]] < -0.15) { continue; }
      for (var s2 = 0; s2 < 7; s2++) {
        var ax = G.arc[(e * 7 + s2) * 3], ay = G.arc[(e * 7 + s2) * 3 + 1], az = G.arc[(e * 7 + s2) * 3 + 2];
        var qx = ax * cyw + az * syw, qz = -ax * syw + az * cyw, qy = ay * cp - qz * sp, qz2 = ay * sp + qz * cp, qs = f / (f - qz2);
        var ppx = cx + qx * R * qs, ppy = cy - qy * R * qs;
        if (s2 === 0) { ctx.moveTo(ppx, ppy); } else { ctx.lineTo(ppx, ppy); }
        G.ax[e * 7 + s2] = ppx; G.ay[e * 7 + s2] = ppy; G.az[e * 7 + s2] = qz2;
      }
    }
    ctx.stroke();
    /* lit synapses */
    for (e = 0; e < E; e++) {
      var en = Math.max(G.ne[ea[e]], G.ne[eb[e]]);
      if (en < 0.05) { continue; }
      for (s2 = 0; s2 < 7; s2++) {
        ax = G.arc[(e * 7 + s2) * 3]; ay = G.arc[(e * 7 + s2) * 3 + 1]; az = G.arc[(e * 7 + s2) * 3 + 2];
        qx = ax * cyw + az * syw; qz = -ax * syw + az * cyw; qy = ay * cp - qz * sp; qz2 = ay * sp + qz * cp; qs = f / (f - qz2);
        G.ax[e * 7 + s2] = cx + qx * R * qs; G.ay[e * 7 + s2] = cy - qy * R * qs; G.az[e * 7 + s2] = qz2;
      }
      var hue = G.ne[ea[e]] >= G.ne[eb[e]] ? G.nh[ea[e]] : G.nh[eb[e]], dz = (G.az[e * 7 + 3] + 1.1) / 2.2;
      ctx.strokeStyle = rgba(HUES[hue], 1);
      ctx.lineWidth = 0.8 + 0.6 * en;
      ctx.globalAlpha = Math.min(1, en * (0.25 + 0.6 * clamp(dz, 0, 1))) * ia;
      ctx.beginPath();
      ctx.moveTo(G.ax[e * 7], G.ay[e * 7]);
      for (s2 = 1; s2 < 7; s2++) { ctx.lineTo(G.ax[e * 7 + s2], G.ay[e * 7 + s2]); }
      ctx.stroke();
    }
    /* resting dots */
    ctx.fillStyle = rgba(C_ICE, 1);
    for (b = 0; b < 2; b++) {
      ctx.globalAlpha = (b ? 0.62 : 0.15) * ia;
      ctx.beginPath();
      for (i = 0; i < N; i++) {
        var front = G.sz[i] >= 0;
        if ((b === 1) !== front) { continue; }
        var rr = b ? 1.25 + 0.55 * G.sz[i] : 0.9;
        ctx.moveTo(G.sx[i] + rr, G.sy[i]);
        ctx.arc(G.sx[i], G.sy[i], rr, 0, TAU);
      }
      ctx.fill();
    }
    /* lit nodes */
    for (i = 0; i < N; i++) {
      var ne = G.ne[i];
      if (ne < 0.03) { continue; }
      var dd = clamp((G.sz[i] + 1) / 2, 0.15, 1), sz = (9 + 36 * ne) * (0.6 + 0.4 * dd);
      ctx.globalAlpha = Math.min(1, ne * (0.3 + 0.7 * dd)) * ia;
      ctx.drawImage(sprites[G.nh[i]], G.sx[i] - sz / 2, G.sy[i] - sz / 2, sz, sz);
    }
    /* pulses with a short tail */
    for (i = 0; i < pulses.length; i++) {
      var pl = pulses[i];
      for (var tl = 0; tl < 4; tl++) {
        var uu = clamp(pl.u - pl.dir * tl * 0.06, 0, 1) * 6, si = Math.min(5, Math.floor(uu)), fu = uu - si, o2 = pl.e * 7 + si;
        var ppx2 = lerp(G.ax[o2], G.ax[o2 + 1], fu), ppy2 = lerp(G.ay[o2], G.ay[o2 + 1], fu), pz = lerp(G.az[o2], G.az[o2 + 1], fu);
        var dz2 = clamp((pz + 1.1) / 2.2, 0.2, 1), psz = (15 - tl * 3) * (0.55 + 0.45 * dz2);
        ctx.globalAlpha = (1 - tl * 0.26) * (0.35 + 0.65 * dz2) * ia;
        ctx.drawImage(sprites[pl.hue], ppx2 - psz / 2, ppy2 - psz / 2, psz, psz);
      }
    }

    /* the scan ring that climbs the globe while the agent thinks */
    if (scanT >= 0) {
      var sy0 = -0.92 + 1.84 * scanT, cs = Math.sqrt(Math.max(0, 1 - sy0 * sy0)), pass, lw = [5, 1.5], al = [0.09, 0.75];
      for (pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (j = 0; j <= 64; j++) {
          var aa = j / 64 * TAU, ux2 = cs * Math.cos(aa) * 1.02, uz2 = cs * Math.sin(aa) * 1.02, uy3 = sy0 * 1.02;
          var xx = ux2 * cyw + uz2 * syw, zz = -ux2 * syw + uz2 * cyw, yy = uy3 * cp - zz * sp, zz2 = uy3 * sp + zz * cp, ss = f / (f - zz2);
          if (j === 0) { ctx.moveTo(cx + xx * R * ss, cy - yy * R * ss); } else { ctx.lineTo(cx + xx * R * ss, cy - yy * R * ss); }
        }
        ctx.strokeStyle = rgba(HUES[1], 1);
        ctx.lineWidth = lw[pass];
        ctx.globalAlpha = al[pass] * Math.sin(PI * scanT) * ia;
        ctx.stroke();
      }
    }

    /* ripple rings that pass in front of the orb */
    for (i = 0; i < waves.length; i++) { wave(0, waves[i], false); }

    /* voice particles on their way in */
    for (i = 0; i < parts.length; i++) {
      var pt = parts[i], pf = (ts - pt.t0) / pt.dur, ease = 1 - Math.pow(1 - clamp(pf, 0, 1), 2);
      for (var tt = 0; tt < 3; tt++) {
        var ef = clamp(ease - tt * 0.05, 0, 1), dist = lerp(pt.d0, R * 1.0, ef), ang2 = pt.a + pt.spin * 0.9 * ef;
        var ppx3 = cx + Math.cos(ang2) * dist, ppy3 = cy + Math.sin(ang2) * dist * 0.78, psz3 = (11 - tt * 3) * (0.7 + 0.5 * pf);
        ctx.globalAlpha = (1 - tt * 0.3) * Math.min(1, pf * 3) * ia;
        ctx.drawImage(sprites[0], ppx3 - psz3 / 2, ppy3 - psz3 / 2, psz3, psz3);
      }
    }

    /* a thin rim of light, so the orb has an edge */
    ctx.globalAlpha = (0.2 + 0.25 * glowK) * ia;
    ctx.lineWidth = 1;
    ctx.strokeStyle = lg;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.015, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /* the dark body of the orb: it dims the rings behind it so the globe reads as solid */
  function body(ia) {
    ctx.globalCompositeOperation = 'source-over';
    var g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.34, R * 0.08, cx, cy, R * 1.04);
    g.addColorStop(0, 'rgba(3,70,92,0.34)');
    g.addColorStop(0.65, 'rgba(0,30,50,0.4)');
    g.addColorStop(1, 'rgba(0,22,38,0.26)');
    ctx.globalAlpha = ia;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.03, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
  }

  /* one still frame, for visitors who prefer less motion */
  function drawStill() {
    if (!G) { return; }
    var save = [vA, vC, vT, glowK, introK];
    now = 4300; vA = 0.22; vC = 0; vT = 0; glowK = 0.36; introK = 1; yaw0 = 0.9;
    waves = [{ t0: now - 760, hue: 2, lvl: 0.9 }];
    if (!sprites.length) { sprites = HUES.map(makeSprite); }
    for (var q = 0; q < 14; q++) { G.ne[Math.floor(rnd() * G.N)] = 0.25 + rnd() * 0.5; }
    for (var m = 0; m < G.N; m++) { if (G.ne[m] > 0) { G.nh[m] = m % 3; } }
    draw(now);
    setPhase('done');
    vA = save[0]; vC = save[1]; vT = save[2]; glowK = save[3]; introK = save[4];
  }

  /* ------------------------------------------------------------------ loop and wiring */
  var on = false, running = false, last = 0, avg = 0, avgDt = 0, nf = 0, FRAME = 1000 / 60, settled = false;
  function loop(ts) {
    if (doc.hidden || !on || settled) { running = false; return; }
    var dt = ts - last;
    if (dt >= FRAME - 2) {
      last = ts;
      var t0 = window.performance.now();
      step(ts, Math.min(dt, 80));
      draw(ts);
      avg += (window.performance.now() - t0 - avg) * 0.1;
      avgDt += (Math.min(dt, 120) - avgDt) * 0.1;
      if (++nf >= 45) {
        nf = 0;
        /* slow either way: too much time in script, or frames arriving well behind the pace this level asks for (painting is slow) */
        if (avg > G.T.limit || avgDt > FRAME * 1.6) {
          if (tier < TIERS.length - 1) { tier++; build(); FRAME = 1000 / TIERS[tier].fps; avg = 0; avgDt = FRAME; layout(); }
          else if (avgDt > FRAME * 2.2) { settled = true; running = false; drawStill(); return; }   /* too slow even at the lowest level: rest on a still picture */
        }
      }
    }
    window.requestAnimationFrame(loop);
  }
  function kick() {
    if (running || reduce || doc.hidden) { return; }
    running = true;
    last = window.performance.now();
    avgDt = FRAME;
    window.requestAnimationFrame(loop);
  }
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden && on) { kick(); } });

  function start() {
    sprites = HUES.map(makeSprite);
    build();
    FRAME = 1000 / TIERS[tier].fps;
    layout();
    if (window.ResizeObserver) { new ResizeObserver(layout).observe(host); } else { window.addEventListener('resize', layout); }
    if (reduce) { drawStill(); root.classList.add('mind-on'); return; }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        en.forEach(function (e) {
          on = e.isIntersecting;
          if (on) { if (introT0 < 0) { introT0 = window.performance.now(); root.classList.add('mind-on'); } kick(); }
        });
      }, { rootMargin: '60px' }).observe(host);
    } else { on = true; introT0 = window.performance.now(); root.classList.add('mind-on'); kick(); }

    /* pointer: lean toward it, tap for a burst */
    var area = host.closest ? host.closest('.hero') : null;
    if (canHover && area) {
      area.addEventListener('pointermove', function (e) {
        var r = cv.getBoundingClientRect();
        pxm = e.clientX - r.left; pym = e.clientY - r.top;
        tx = clamp((pxm - cx) / (W * 0.6), -1, 1); ty = clamp((pym - cy) / (H * 0.9), -1, 1);
        pOn = 1;
      }, { passive: true });
      area.addEventListener('pointerleave', function () { pOn = 0; });
    }
    host.addEventListener('pointerdown', function (e) {
      if (reduce || !G) { return; }
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, bi = -1, bd = 1e9;
      for (var i = 0; i < G.N; i++) { if (G.sz[i] < -0.05) { continue; } var dx = G.sx[i] - x, dy = G.sy[i] - y, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; bi = i; } }
      if (bi >= 0) { fire(bi, 1, 1); }
      spawnWave(1, 1); spawnWave(2, 0.8);
      vK = 1;
    }, { passive: true });
  }

  function boot() { try { start(); } catch (err) { if (window.console && console.error) { console.error('mind:', err && err.message ? err.message : err); } } }
  /* start after the first frame has been painted, in a task of its own, so the orb never holds up the first paint */
  if (window.requestAnimationFrame) { window.requestAnimationFrame(function () { window.setTimeout(boot, 0); }); } else { boot(); }
})();
