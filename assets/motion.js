/* Vynka motion script
   Decoration only: every page is complete HTML without it, and nothing here is needed to read or use the site.
   Draws the sound wall, plays the example call in the hero, and drives a few scroll effects.
   Pauses when a tab is hidden or an effect is off screen, and stays still for visitors who prefer reduced motion. */
(function () {
  'use strict';
  var doc = document;
  var root = doc.documentElement;
  function $(s, c) { return (c || doc).querySelector(s); }
  function $all(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function guard(fn) { try { fn(); } catch (e) { /* a broken effect must never break the page */ if (window.console && console.error) { console.error('motion:', e && e.message ? e.message : e); } } }

  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  var canHover = !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);
  var FRAME = coarse ? 1000 / 30 : 1000 / 60;

  /* small seeded random generator, so the wall looks the same on every visit */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* speech-shaped amplitudes: short "words" that swell and fall, with a breath of quiet between them */
  function speechAmps(n, seed) {
    var r = rng(seed), a = new Array(n), i = 0;
    while (i < n) {
      var len = 3 + Math.floor(r() * 6), peak = 0.5 + r() * 0.5;
      for (var k = 0; k < len && i < n; k++, i++) {
        a[i] = Math.max(0.1, peak * Math.pow(Math.sin(Math.PI * (k + 0.5) / len), 0.7) * (0.8 + r() * 0.2));
      }
      var gap = 1 + Math.floor(r() * 2);
      for (var g = 0; g < gap && i < n; g++, i++) { a[i] = 0.07 + r() * 0.08; }
    }
    return a;
  }

  var AGENT = [124, 242, 190];   /* mint: the agent's voice */
  var CALLER = [34, 200, 235];   /* sky cyan: the caller's voice */
  var WHITE = [233, 251, 249];
  var INK = [0, 24, 42];
  /* the logo's sweep, used for the ambient bars: cyan, aqua, mint, pale lime */
  var STOPS = [[2, 187, 215], [20, 233, 228], [99, 222, 178], [205, 249, 194]];
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a.toFixed(3) + ')'; }
  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function brand(f) {
    var p = clamp(f, 0, 1) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(p));
    return mix(STOPS[i], STOPS[i + 1], p - i);
  }

  /* ------------------------------------------------------------------ the sound wall */
  var walls = [];
  var hero = null; // the example call, when the page has one

  function Wall(cv, mode) {
    this.cv = cv; this.mode = mode; this.ctx = cv.getContext('2d');
    this.w = 0; this.h = 0; this.dpr = 1; this.n = 0; this.bw = 5; this.gap = 4; this.x0 = 0;
    this.amp = []; this.spk = []; this.on = false; this.last = 0; this.lastSp = 0;
    this.px = -9999; this.pxs = -9999; this.pa = 0; this.pam = 0;
    this.seed = mode === 'hero' ? 7 : (mode === 'cta' ? 21 : 13);
  }
  Wall.prototype.layout = function () {
    var r = this.cv.getBoundingClientRect();
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.w && h === this.h && dpr === this.dpr) { return; }
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.bw = w < 520 ? 4 : (w >= 1100 && this.mode === 'hero' ? 6 : 5);
    this.gap = w < 520 ? 3 : 4;
    var pitch = this.bw + this.gap;
    this.n = Math.max(8, Math.floor((w + this.gap) / pitch));
    this.x0 = Math.round((w - (this.n * pitch - this.gap)) / 2);
    this.amp = speechAmps(this.n, this.seed);
    this.spk = new Array(this.n);
    for (var i = 0; i < this.n; i++) { this.spk[i] = hero ? hero.speakerAt((i + 0.5) / this.n) : -1; }
    this.limits();
    this.makeGrads();
    this.draw(this.last);
  };
  /* one vertical gradient per speaker, shared by every bar: tall bars reach the lighter colours */
  Wall.prototype.makeGrads = function () {
    var ctx = this.ctx, h = this.h;
    var a = ctx.createLinearGradient(0, h, 0, 0);
    a.addColorStop(0, 'rgb(20,233,228)'); a.addColorStop(0.55, 'rgb(99,222,178)'); a.addColorStop(1, 'rgb(205,249,194)');
    var c = ctx.createLinearGradient(0, h, 0, 0);
    c.addColorStop(0, 'rgb(1,157,183)'); c.addColorStop(0.6, 'rgb(2,187,215)'); c.addColorStop(1, 'rgb(150,226,255)');
    this.gA = a; this.gC = c;
  };
  /* keep the bars from running up behind the headline copy: they may rise as far as the text above them allows,
     and are free to rise behind the (frosted) call console on the right */
  Wall.prototype.limits = function () {
    var n = this.n, lim = new Array(n), i;
    for (i = 0; i < n; i++) { lim[i] = 1; }
    this.lim = lim;
    if (this.mode !== 'hero') { return; }
    var copy = $('.hero-copy'), cr = this.cv.getBoundingClientRect();
    if (!copy) { return; }
    var tr = copy.getBoundingClientRect(), maxH = this.h * 0.95;
    var room = clamp((cr.bottom - tr.bottom - 14) / maxH, 0.24, 1);
    if (room >= 1) { return; }
    for (i = 0; i < n; i++) {
      var x = cr.left + this.x0 + i * (this.bw + this.gap);
      var t = clamp((x - (tr.right - 120)) / 200, 0, 1);
      t = t * t * (3 - 2 * t);
      lim[i] = lerp(room, 1, t);
    }
  };
  Wall.prototype.bar = function (x, hgt) {
    var ctx = this.ctx, y = this.h - hgt, w = this.bw;
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, hgt, w / 2); } else { ctx.rect(x, y, w, hgt); }
    ctx.fill();
  };
  Wall.prototype.draw = function (now) {
    this.last = now;
    if (!this.n) { return; }
    var ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    // the pointer gently lifts the bars it passes over
    this.pam += (this.pa - this.pam) * 0.09;
    this.pxs = this.pxs < -9000 ? this.px : this.pxs + (this.px - this.pxs) * 0.2;
    if (this.mode === 'hero' && hero) { this.drawHero(now); }
    else if (this.mode === 'cta') { this.drawCta(now); }
    else { this.drawAmbient(now); }
  };
  Wall.prototype.lift = function (x) {
    if (this.pam < 0.01) { return 0; }
    var d = (x - this.pxs) / 110;
    return this.pam * Math.exp(-d * d);
  };
  Wall.prototype.cap = function (x, hgt) {
    var ctx = this.ctx, y = this.h - hgt, w = this.bw, ch = Math.min(hgt, w * 1.4);
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, ch, w / 2); } else { ctx.rect(x, y, w, ch); }
    ctx.fill();
  };
  Wall.prototype.drawHero = function (now) {
    var ctx = this.ctx, st = hero.state(), n = this.n, pitch = this.bw + this.gap, maxH = this.h * 0.95, P = st.p, fade = st.fade;
    var live = !st.done && P > 0 && P < 1, hx = this.x0 + P * (n * pitch - this.gap);
    if (live) {
      // a soft pool of light under the playhead, tinted by whoever is speaking
      var now_sp = this.spk[clamp(Math.round(P * (n - 1)), 0, n - 1)];
      if (now_sp >= 0) { this.lastSp = now_sp; }
      var rad = Math.max(220, this.h * 1.1), rg = ctx.createRadialGradient(hx, this.h, 0, hx, this.h, rad);
      rg.addColorStop(0, rgba(this.lastSp === 1 ? CALLER : AGENT, 0.34 * fade));
      rg.addColorStop(1, rgba(this.lastSp === 1 ? CALLER : AGENT, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(hx - rad, 0, rad * 2, this.h);
    }
    for (var i = 0; i < n; i++) {
      var c = (i + 0.5) / n, a = this.amp[i], x = this.x0 + i * pitch, lift = this.lift(x + this.bw / 2), hh, col, alpha, capA = 0, lim = this.lim ? this.lim[i] : 1, grad = null, shine = 0;
      if (c <= P) {
        var sp = this.spk[i];
        if (sp < 0) { hh = 3 + a * maxH * 0.1; col = WHITE; alpha = 0.24; }
        else {
          var glow = Math.exp(-((P - c) * hero.speechLen) / 650);
          var pulse = st.speaking ? 1 + glow * 0.45 * Math.sin(now * 0.026 + i * 1.7) : 1;
          // once the call has ended the settled bars breathe, so the wall never freezes
          if (st.done) { pulse = 1 + 0.06 * Math.sin(now * 0.0023 + i * 0.37); }
          hh = maxH * a * (0.68 + 0.32 * glow) * pulse;
          grad = sp === 0 ? this.gA : this.gC;
          shine = glow * 0.5;
          alpha = 0.72 + 0.28 * glow;
          capA = st.done ? 0 : glow;
        }
      } else {
        hh = 3 + a * maxH * 0.17; col = WHITE; alpha = 0.2;
      }
      hh = Math.min(this.h, (hh * (1 + lift * 0.55) + lift * 10) * lim);
      hh = Math.max(3, hh);
      var a1 = Math.min(1, alpha + lift * 0.3) * fade;
      if (grad) {
        ctx.globalAlpha = a1; ctx.fillStyle = grad; this.bar(x, hh); ctx.globalAlpha = 1;
        if (shine > 0.02) { ctx.fillStyle = rgba(WHITE, shine * 0.7 * a1); this.bar(x, hh); }
      } else {
        ctx.fillStyle = rgba(col, a1); this.bar(x, hh);
      }
      if (capA > 0.12) { ctx.fillStyle = rgba(WHITE, Math.min(1, capA * 0.95) * fade); this.cap(x, hh); }
    }
    if (live) {
      var g = ctx.createLinearGradient(0, 0, 0, this.h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,255,255,.9)');
      ctx.fillStyle = g;
      ctx.fillRect(hx - 1, 0, 2, this.h);
    }
  };
  Wall.prototype.drawAmbient = function (now) {
    var n = this.n, pitch = this.bw + this.gap, t = reduce ? 0 : now;
    for (var i = 0; i < n; i++) {
      var x = this.x0 + i * pitch, f = i / (n - 1), lift = this.lift(x + this.bw / 2);
      var wave = 0.55 + 0.45 * Math.sin(t * 0.0013 + i * 0.22);
      var hh = Math.min(this.h, this.h * 0.9 * this.amp[i] * wave * (1 + lift * 0.6) + 3);
      ctx_fill(this.ctx, brand(f), 0.5 + lift * 0.4);
      this.bar(x, hh);
    }
  };
  Wall.prototype.drawCta = function (now) {
    var n = this.n, pitch = this.bw + this.gap, t = reduce ? 3000 : now;
    var pos = ((t % 7000) / 7000) * 1.4 - 0.2;
    for (var i = 0; i < n; i++) {
      var x = this.x0 + i * pitch, f = i / (n - 1), d = f - pos, glow = Math.exp(-d * d * 55), lift = this.lift(x + this.bw / 2);
      var wave = 0.5 + 0.5 * Math.sin(t * 0.0011 + i * 0.2);
      var hh = Math.min(this.h, this.h * 0.88 * this.amp[i] * wave * (0.8 + 0.55 * glow + lift * 0.5) + 3);
      ctx_fill(this.ctx, INK, 0.1 + 0.46 * glow + lift * 0.3);
      this.bar(x, hh);
    }
  };
  function ctx_fill(ctx, col, a) { ctx.fillStyle = rgba(col, Math.min(1, a)); }

  /* ------------------------------------------------------------------ the example call in the hero */
  function HeroCall(con) {
    this.con = con;
    this.lines = $all('.line', con);
    this.words = this.lines.map(function (l) { return $all('.w', l); });
    this.who = this.lines.map(function (l) { return l.classList.contains('agent') ? 0 : 1; });
    this.timeEl = $('.c-time', con);
    this.tr = $('.tr', con);
    this.trIn = $('.tr-in', con);
    var lead = 1500, t = lead, who = this.who;
    this.seg = this.lines.map(function (l, i) {
      var d = parseInt(l.getAttribute('data-dur'), 10) || 2000, s = { start: t, end: t + d };
      t += d + (who[i + 1] === 0 ? 780 : 440);   /* a longer beat before the agent replies: it is thinking */
      return s;
    });
    /* the captured facts appear one by one, a moment after the line they come from */
    var seg = this.seg;
    this.chips = $all('.c-out .tag', con);
    this.chipAt = this.chips.map(function (c) {
      var at = parseInt(c.getAttribute('data-at'), 10), d = parseInt(c.getAttribute('data-d'), 10) || 0;
      return isNaN(at) ? 1e9 : seg[Math.min(at, seg.length - 1)].end + d;
    });
    this.chipOn = this.chips.map(function () { return false; });
    this.speechStart = lead;
    this.speechEnd = this.seg[this.seg.length - 1].end;
    this.speechLen = this.speechEnd - this.speechStart;
    this.fadeLen = 1000;
    this.loopLen = this.speechEnd + 5200 + this.fadeLen;
    this.t = 0;
    this.c = { shown: -1, word: -1, who: 'idle', done: false, sec: -1 };
  }
  HeroCall.prototype.speakerAt = function (frac) {
    var ms = this.speechStart + frac * this.speechLen;
    for (var i = 0; i < this.seg.length; i++) { if (ms >= this.seg[i].start && ms < this.seg[i].end) { return this.who[i]; } }
    return -1;
  };
  HeroCall.prototype.state = function () {
    var t = this.t, speaking = false;
    for (var i = 0; i < this.seg.length; i++) { if (t >= this.seg[i].start && t < this.seg[i].end) { speaking = true; } }
    var p = clamp((t - this.speechStart) / this.speechLen, 0, 1);
    var fade = t > this.loopLen - this.fadeLen ? clamp((this.loopLen - t) / this.fadeLen, 0, 1) : 1;
    return { p: p, speaking: speaking, fade: fade, done: t >= this.speechEnd };
  };
  HeroCall.prototype.reset = function () {
    this.lines.forEach(function (l) { l.classList.remove('shown', 'past'); });
    this.words.forEach(function (ws) { ws.forEach(function (w) { w.classList.remove('on', 'now'); }); });
    this.con.classList.remove('done');
    this.con.setAttribute('data-who', 'idle');
    if (this.timeEl) { this.timeEl.textContent = '00:00'; }
    this.chips.forEach(function (c) { c.classList.remove('on'); });
    this.chipOn = this.chips.map(function () { return false; });
    this.t = 0;
    this.c = { shown: -1, word: -1, who: 'idle', done: false, sec: -1 };
    this.follow();
  };
  HeroCall.prototype.showAll = function () {
    this.lines.forEach(function (l) { l.classList.add('shown'); });
    this.words.forEach(function (ws) { ws.forEach(function (w) { w.classList.add('on'); }); });
    this.con.classList.add('done');
    this.con.setAttribute('data-who', 'idle');
    this.t = this.speechEnd;
    this.fixTime(this.speechLen);
  };
  /* the transcript is a window: keep the newest line in view and let older ones slide up under the fade */
  HeroCall.prototype.follow = function () {
    var tr = this.tr, inner = this.trIn, n = this.c.shown, sy = 0;
    if (!tr || !inner) { return; }
    if (n >= 0 && !reduce) {
      var l = this.lines[n];
      sy = Math.max(0, l.offsetTop + l.offsetHeight - tr.clientHeight);
    }
    inner.style.setProperty('--sy', String(Math.round(sy)));
    tr.classList.toggle('sc', sy > 0);
  };
  HeroCall.prototype.fixTime = function (ms) {
    if (!this.timeEl) { return; }
    var s = Math.round(ms / 1000);
    this.timeEl.textContent = '00:' + (s < 10 ? '0' : '') + s;
  };
  HeroCall.prototype.step = function (dt) {
    this.t += dt;
    if (this.t >= this.loopLen) { this.reset(); }
    var t = this.t, c = this.c, i, who = 'idle', active = -1;
    for (i = 0; i < this.seg.length; i++) {
      if (t >= this.seg[i].start && c.shown < i) { this.lines[i].classList.add('shown'); if (i > 0) { this.lines[i - 1].classList.add('past'); } c.shown = i; c.word = -1; this.follow(); }
      if (t >= this.seg[i].start && t < this.seg[i].end) { active = i; who = this.who[i] === 0 ? 'agent' : 'caller'; }
    }
    if (active >= 0) {
      var ws = this.words[active], k = Math.min(ws.length, Math.floor((t - this.seg[active].start) / (this.seg[active].end - this.seg[active].start) * ws.length) + 1);
      if (k !== c.word) {
        for (i = 0; i < ws.length; i++) {
          ws[i].classList.toggle('on', i < k);
          ws[i].classList.toggle('now', i === k - 1);
        }
        c.word = k;
      }
    } else if (c.word !== -2) {
      // between turns: settle every spoken word
      for (i = 0; i <= c.shown; i++) { this.words[i].forEach(function (w) { w.classList.add('on'); w.classList.remove('now'); }); }
      c.word = -2;
    }
    if (who !== c.who) { this.con.setAttribute('data-who', who); c.who = who; }
    var done = t >= this.speechEnd + 250;
    if (done !== c.done) { this.con.classList.toggle('done', done); c.done = done; }
    for (i = 0; i < this.chips.length; i++) {
      var chipNow = t >= this.chipAt[i];
      if (chipNow !== this.chipOn[i]) { this.chips[i].classList.toggle('on', chipNow); this.chipOn[i] = chipNow; }
    }
    var sec = Math.floor(clamp(t - this.speechStart, 0, this.speechLen) / 1000);
    if (sec !== c.sec) { this.fixTime(sec * 1000); c.sec = sec; }
  };

  /* ------------------------------------------------------------------ one animation loop for everything on screen */
  var running = false, lastTs = 0, heroOn = false;
  function frame(ts) {
    if (doc.hidden) { running = false; return; }
    var dt = Math.min(100, ts - lastTs);
    if (dt >= FRAME - 1.5) {
      lastTs = ts;
      var any = false;
      if (hero && heroOn) { hero.step(dt); any = true; }
      for (var i = 0; i < walls.length; i++) {
        var w = walls[i];
        if (w.on) { w.draw(ts); any = true; }
      }
      if (!any) { running = false; return; }
    }
    window.requestAnimationFrame(frame);
  }
  function kick() {
    if (running || reduce || doc.hidden) { return; }
    running = true;
    lastTs = window.performance.now();
    window.requestAnimationFrame(frame);
  }
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) { kick(); } });

  function initWalls() {
    var cvs = $all('canvas.wall');
    var con = $('[data-console]');
    if (con) {
      hero = new HeroCall(con);
      window.vynkaCall = hero;   /* read by mind.js, which draws the orb in step with the call */
      if (reduce) { hero.showAll(); }
      else {
        var rz = 0;
        window.addEventListener('resize', function () { window.clearTimeout(rz); rz = window.setTimeout(function () { hero.follow(); }, 150); });
      }
    }
    cvs.forEach(function (cv) {
      var mode = cv.getAttribute('data-wall') || 'ambient';
      if (mode === 'hero' && !hero) { mode = 'ambient'; }
      if (!cv.getContext) { return; }
      var w = new Wall(cv, mode);
      walls.push(w);
      w.layout();
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(function () { w.layout(); w.limits(); });
        ro.observe(cv);
        if (mode === 'hero' && cv.parentNode) { ro.observe(cv.parentNode); }
      }
      if (mode === 'hero' && doc.fonts && doc.fonts.ready) { doc.fonts.ready.then(function () { w.limits(); w.draw(w.last); }); }
      if (reduce) {
        // one still frame
        if (mode === 'hero') { w.draw(0); }
        return;
      }
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (en) {
          en.forEach(function (e) {
            w.on = e.isIntersecting;
            if (mode === 'hero') { heroOn = e.isIntersecting; if (con) { con.classList.toggle('off', !e.isIntersecting); } }
            if (e.isIntersecting) { kick(); }
          });
        }, { rootMargin: '80px' }).observe(cv);
      } else { w.on = true; if (mode === 'hero') { heroOn = true; } kick(); }
      // pointer: lift the bars under the cursor
      var host = cv.parentNode;
      if (canHover && host) {
        host.addEventListener('pointermove', function (e) {
          var r = cv.getBoundingClientRect();
          w.px = e.clientX - r.left;
          w.pa = (e.clientY >= r.top - 140 && e.clientY <= r.bottom + 40) ? 1 : 0;
        }, { passive: true });
        host.addEventListener('pointerleave', function () { w.pa = 0; });
      }
    });
    if (con && !reduce) { root.classList.add('con-ready'); hero.reset(); }
    else if (con) { root.classList.add('con-ready'); }
  }

  /* ------------------------------------------------------------------ pointer spotlight on tiles and plans */
  function initSpotlight() {
    if (!canHover || reduce) { return; }
    doc.addEventListener('pointermove', function (e) {
      var el = e.target.closest ? e.target.closest('.tile, .plan') : null;
      if (!el) { return; }
      var r = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      el.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
  }

  /* ------------------------------------------------------------------ scroll-linked effects: step timelines and the word-by-word statement */
  var lists = [], scrubs = [];
  function initScroll() {
    lists = $all('.steps-list');
    $all('[data-scrub]').forEach(function (p) {
      var words = p.textContent.replace(/\s+/g, ' ').trim().split(' ');
      p.textContent = '';
      var spans = words.map(function (w, i) {
        var s = doc.createElement('span');
        s.className = 'sw' + (reduce ? ' lit' : '');
        s.textContent = w;
        p.appendChild(s);
        if (i < words.length - 1) { p.appendChild(doc.createTextNode(' ')); }
        return s;
      });
      scrubs.push({ el: p, spans: spans, lit: reduce ? spans.length : 0 });
    });
    if (reduce) {
      lists.forEach(function (l) { l.style.setProperty('--tp', '1'); $all(':scope > li', l).forEach(function (li) { li.classList.add('on'); }); });
      return;
    }
    var vh = window.innerHeight, ticking = false;
    function update() {
      ticking = false;
      vh = window.innerHeight;
      lists.forEach(function (l) {
        var r = l.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) { return; }
        var line = vh * 0.62;
        l.style.setProperty('--tp', clamp((line - r.top - 24) / Math.max(1, r.height - 48), 0, 1).toFixed(3));
        $all(':scope > li', l).forEach(function (li) { li.classList.toggle('on', li.getBoundingClientRect().top + 24 <= line); });
      });
      scrubs.forEach(function (s) {
        var r = s.el.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) { if (r.top > vh + 100) { s.lit = 0; } else { s.lit = s.spans.length; } }
        else { s.lit = Math.round(clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35), 0, 1) * s.spans.length * 1.04); }
        s.spans.forEach(function (sp, i) { var on = i < s.lit; if (on !== sp.classList.contains('lit')) { sp.classList.toggle('lit', on); } });
      });
    }
    function onScroll() { if (!ticking) { ticking = true; window.requestAnimationFrame(update); } }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  /* ------------------------------------------------------------------ pricing calculator (first band only) */
  function initCalc() {
    var box = $('[data-calc]');
    if (!box) { return; }
    var range = $('input[type=range]', box), calls = $('[data-calc-calls]', box), total = $('[data-calc-total]', box);
    if (!range || !calls || !total) { return; }
    function fmt(n) { try { return n.toLocaleString('en-IN'); } catch (e) { return String(n); } }
    function upd() {
      var v = parseInt(range.value, 10) || 0;
      calls.textContent = fmt(v);
      total.textContent = '₹' + fmt(v * 10);
      range.style.setProperty('--p', (v / (parseInt(range.max, 10) || 5000) * 100) + '%');
    }
    range.addEventListener('input', upd);
    upd();
    box.hidden = false;
  }

  /* ------------------------------------------------------------------ draw the sections below the fold
     The stylesheet draws them lazily at first (content-visibility), which keeps the first paint fast. Right after that they are drawn one
     by one, a section per task. A fully drawn page scrolls without surprises, and tools that measure the page (accessibility scanners,
     print, find in page) see true positions instead of placeholder heights. data-cv="done" on <html> marks the end. */
  function drawSections() {
    var list = $all('.band,.section,.statement,.final,.site-footer');
    var i = 0;
    function next() {
      if (i >= list.length) { root.setAttribute('data-cv', 'done'); return; }
      var el = list[i++];
      el.style.contentVisibility = 'visible';
      while (i < list.length && el.contains(list[i])) { list[i++].style.contentVisibility = 'visible'; }  /* nested sections share one layout pass */
      window.setTimeout(function () { guard(next); }, 24);
    }
    next();
  }

  /* start each effect in its own task, after the first frame has been painted, so none of them holds up the first paint */
  function later(fn) { window.setTimeout(function () { guard(fn); }, 0); }
  function go() { later(initWalls); later(initSpotlight); later(initScroll); later(initCalc); later(drawSections); }
  if (window.requestAnimationFrame) { window.requestAnimationFrame(function () { window.setTimeout(go, 0); }); } else { go(); }
})();
