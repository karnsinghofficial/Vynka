/* Vynka site script
   Progressive enhancement only: every page is complete HTML without it.
   Handles theme, navigation, reveal-on-scroll, accessible modals, lead forms and no-PII analytics events. */
(function () {
  'use strict';
  var CFG = window.VYNKA || {};
  var doc = document;
  var root = doc.documentElement;
  function $(s, c) { return (c || doc).querySelector(s); }
  function $all(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }
  function sget(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function sset(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.add('rv');

  /* ------------------------------------------------------------------ analytics (no PII) */
  window.dataLayer = window.dataLayer || [];
  var BLOCKED_KEYS = /(e-?mail|phone|mobile|name|message|transcript|company|address)/i;
  var EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
  var LONG_DIGITS = /\d{7,}/;
  function clean(params) {
    var out = {};
    Object.keys(params || {}).forEach(function (k) {
      var v = params[k];
      if (BLOCKED_KEYS.test(k) && k !== 'page_path' && k !== 'form_id' && k !== 'cta_label' && k !== 'cta_location') { return; }
      if (typeof v === 'string') {
        if (EMAIL_LIKE.test(v) || LONG_DIGITS.test(v)) { return; }
        v = v.slice(0, 100);
      }
      out[k] = v;
    });
    return out;
  }
  function track(name, params) {
    var p = clean(params);
    p.page_path = window.location.pathname;
    if (window.gtag && CFG.ga) { window.gtag('event', name, p); }
    else { var o = { event: name }; Object.keys(p).forEach(function (k) { o[k] = p[k]; }); window.dataLayer.push(o); }
  }
  window.vynkaTrack = track;
  if (CFG.ga) {
    window.gtag = function () { window.dataLayer.push(arguments); };
    var gs = doc.createElement('script');
    gs.async = true;
    gs.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(CFG.ga);
    doc.head.appendChild(gs);
    window.gtag('js', new Date());
    window.gtag('config', CFG.ga, { send_page_view: false, anonymize_ip: true });
  }
  track('page_view', { page_type: CFG.pageType || 'page', content_group: CFG.contentGroup || 'site' });

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-cta]') : null;
    if (t) { track('cta_click', { cta_label: t.getAttribute('data-cta'), cta_location: t.getAttribute('data-loc') || 'page' }); }
    var c = e.target.closest ? e.target.closest('a[href^="mailto:"],a[href^="tel:"],a[href^="https://wa.me/"]') : null;
    if (c) {
      var ch = c.getAttribute('href');
      track('contact_click', { contact_method: ch.indexOf('tel:') === 0 ? 'phone' : (ch.indexOf('mailto:') === 0 ? 'email' : 'whatsapp'), contact_location: c.getAttribute('data-loc') || 'page' });
    }
  });

  /* ------------------------------------------------------------------ attribution (first touch in this session) */
  function refOrigin() {
    try {
      if (!doc.referrer) { return ''; }
      var u = new URL(doc.referrer);
      if (u.origin === window.location.origin) { return ''; }
      return u.origin + u.pathname;
    } catch (e) { return ''; }
  }
  function attribution() {
    var a = null;
    try { a = JSON.parse(sget('vynka_attr') || 'null'); } catch (e) { a = null; }
    if (!a) {
      var q = new URLSearchParams(window.location.search);
      a = { landing: window.location.pathname, referrer: refOrigin(), utm_source: q.get('utm_source') || '', utm_medium: q.get('utm_medium') || '', utm_campaign: q.get('utm_campaign') || '', utm_content: q.get('utm_content') || '', utm_term: q.get('utm_term') || '' };
      sset('vynka_attr', JSON.stringify(a));
    }
    return a;
  }
  function sourceCategory(a) {
    var m = (a.utm_medium || '').toLowerCase(), s = (a.utm_source || '').toLowerCase(), r = (a.referrer || '').toLowerCase();
    if (/cpc|ppc|paid|display|cpm/.test(m)) { return 'paid'; }
    if (/email|newsletter/.test(m)) { return 'email'; }
    if (/social/.test(m) || /(facebook|instagram|linkedin|twitter|x\.com|t\.co|youtube)/.test(s + ' ' + r)) { return 'social'; }
    if (m === 'organic' || (!m && /(google|bing|duckduckgo|yahoo|ecosia)\./.test(r))) { return 'organic'; }
    if (r) { return 'referral'; }
    return 'direct';
  }
  attribution();

  /* ------------------------------------------------------------------ theme */
  var themeBtn = $('#theme-toggle');
  function applyTheme(next) {
    root.setAttribute('data-theme', next);
    try { window.localStorage.setItem('vynka-theme', next); } catch (e) { /* ignore */ }
  }
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var cur = root.getAttribute('data-theme');
      if (!cur) { cur = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'; }
      var next = cur === 'dark' ? 'light' : 'dark';
      if (!doc.startViewTransition || reduceMotion) { applyTheme(next); return; }
      // the new theme opens as a circle from the button
      var r = themeBtn.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      var radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      root.classList.add('theme-vt');
      var vt = doc.startViewTransition(function () { applyTheme(next); });
      vt.ready.then(function () {
        root.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
          { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)', pseudoElement: '::view-transition-new(root)' });
      }).catch(function () { /* ignore */ });
      vt.finished.then(function () { root.classList.remove('theme-vt'); }, function () { root.classList.remove('theme-vt'); });
    });
  }

  /* ------------------------------------------------------------------ navigation */
  var navList = $('#nav-list');
  var burger = $('#burger');
  function setMenu(open) {
    if (!navList || !burger) { return; }
    navList.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    root.classList.toggle('menu-open', open);
  }
  if (burger) { burger.addEventListener('click', function () { setMenu(!navList.classList.contains('open')); }); }
  function closeSubs(except) {
    $all('.nav-item.open').forEach(function (li) {
      if (li !== except) {
        li.classList.remove('open');
        var b = $('.nav-btn', li);
        if (b) { b.setAttribute('aria-expanded', 'false'); }
      }
    });
  }
  var canHover = window.matchMedia && window.matchMedia('(hover: hover) and (min-width: 961px)').matches;
  $all('.nav-btn').forEach(function (btn) {
    var li = btn.parentNode;
    function open(v) { closeSubs(v ? li : null); li.classList.toggle('open', v); btn.setAttribute('aria-expanded', v ? 'true' : 'false'); }
    btn.addEventListener('click', function (e) {
      if (e.detail !== 0 && li.getAttribute('data-hover') === '1' && li.classList.contains('open')) { return; }
      open(!li.classList.contains('open'));
    });
    if (canHover) {
      li.addEventListener('mouseenter', function () { li.setAttribute('data-hover', '1'); open(true); });
      li.addEventListener('mouseleave', function () { li.removeAttribute('data-hover'); open(false); });
    }
    li.addEventListener('focusout', function (e) {
      if (e.relatedTarget && !li.contains(e.relatedTarget)) { open(false); }
    });
  });
  doc.addEventListener('click', function (e) {
    if (!e.target.closest('.nav-item')) { closeSubs(); }
    if (e.target.closest('#nav-list a')) { setMenu(false); }
  });
  var mq = window.matchMedia ? window.matchMedia('(min-width: 961px)') : null;
  if (mq && mq.addEventListener) { mq.addEventListener('change', function () { setMenu(false); closeSubs(); }); }

  /* ------------------------------------------------------------------ reveal on scroll, progress, back to top */
  var revealEls = $all('.reveal');
  if (revealEls.length) {
    if (!('IntersectionObserver' in window) || reduceMotion) {
      revealEls.forEach(function (el) { el.classList.add('in'); });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
      }, { threshold: 0.12 });
      revealEls.forEach(function (el) { io.observe(el); });
    }
  }
  var progress = $('#progress');
  var backTop = $('#back-top');
  var siteHeader = $('#site-header');
  var ticking = false;
  function onScroll() {
    if (ticking) { return; }
    ticking = true;
    window.requestAnimationFrame(function () {
      var d = root;
      var max = d.scrollHeight - d.clientHeight;
      if (progress) { progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, d.scrollTop / max) : 0) + ')'; }
      if (backTop) { backTop.classList.toggle('show', d.scrollTop > 600); }
      if (siteHeader) { siteHeader.classList.toggle('is-scrolled', d.scrollTop > 8); }
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var pv = $('[data-track-view="pricing"]');
  if (pv && 'IntersectionObserver' in window) {
    var pio = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting) { track('view_pricing', { pricing_version: CFG.pricingVersion || '' }); pio.disconnect(); }
    }, { threshold: 0.25 });
    pio.observe(pv);
  }

  /* ------------------------------------------------------------------ forms */
  var KIND_COPY = {
    demo: 'Thanks. We have received your request and will contact you to confirm a time.',
    quote: 'Thanks. We have received your request and will be in touch about your quote.',
    access: 'Thanks. We have received your request. Our senior advisor will get in touch soon.',
    contact: 'Thanks. We have received your message and will get back to you.'
  };
  function newSid() {
    try { if (window.crypto && window.crypto.randomUUID) { return window.crypto.randomUUID(); } } catch (e) { /* ignore */ }
    return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function normalisePhone(raw) {
    var s = String(raw || '').trim();
    if (!s) { return ''; }
    var plus = s.charAt(0) === '+';
    var d = s.replace(/\D/g, '');
    if (plus) { return d.length >= 8 && d.length <= 15 ? '+' + d : null; }
    if (d.length === 10 && /^[6-9]/.test(d)) { return '+91' + d; }
    if (d.length === 11 && d.charAt(0) === '0' && /^[6-9]/.test(d.charAt(1))) { return '+91' + d.slice(1); }
    if (d.length === 12 && d.indexOf('91') === 0 && /^[6-9]/.test(d.charAt(2))) { return '+' + d; }
    if (d.length === 13 && d.indexOf('0091') === 0) { return '+' + d.slice(2); }
    return null;
  }
  function validEmail(v) { return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
  function todayLocal() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function setErr(form, name, msg) {
    var f = form.elements[name];
    var out = $('[data-err="' + name + '"]', form);
    if (!f) { return; }
    if (msg) { f.setAttribute('aria-invalid', 'true'); if (out) { out.textContent = msg; } }
    else { f.removeAttribute('aria-invalid'); if (out) { out.textContent = ''; } }
  }
  function validate(form, kind) {
    var errs = {};
    var g = function (n) { return form.elements[n] ? String(form.elements[n].value || '').trim() : ''; };
    var name = g('name'), email = g('email'), phone = g('phone');
    if (name.length < 2 || name.length > 80) { errs.name = 'Please enter your full name'; }
    if (!validEmail(email)) { errs.email = 'Please enter a valid email address'; }
    var phoneRequired = kind !== 'contact';
    var p = phone ? normalisePhone(phone) : '';
    if (phoneRequired && !phone) { errs.phone = 'Please enter your phone number'; }
    else if (phone && p === null) { errs.phone = 'Enter a valid number. Indian mobiles need no country code, other countries start with + and the code'; }
    if (g('company').length > 120) { errs.company = 'Company name is too long'; }
    if (g('message').length > 1000) { errs.message = 'Please keep the message under 1000 characters'; }
    if (kind === 'contact') {
      var topic = g('topic');
      if (['implementation', 'support', 'other'].indexOf(topic) !== -1 && g('message').length < 5) { errs.message = 'Please tell us a little about your question'; }
    }
    if (form.elements.date) {
      var dt = g('date'), tm = g('time');
      if (dt && !tm) { errs.time = 'Please add a preferred time as well'; }
      if (tm && !dt) { errs.date = 'Please add a preferred date as well'; }
      if (dt && dt < todayLocal()) { errs.date = 'Please choose today or a future date'; }
    }
    return { errs: errs, phone: p };
  }
  function lock(form, busy) {
    var b = $('button[type="submit"]', form);
    if (!b) { return; }
    b.disabled = busy;
    if (busy) { b.setAttribute('data-label', b.textContent); b.textContent = 'Sending...'; }
    else if (b.getAttribute('data-label')) { b.textContent = b.getAttribute('data-label'); }
  }
  function send(payload) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? window.setTimeout(function () { ctrl.abort(); }, 20000) : null;
    var opts = { method: 'POST', body: new URLSearchParams(payload) };
    if (ctrl) { opts.signal = ctrl.signal; }
    return window.fetch(CFG.endpoint, opts).then(function (r) {
      if (timer) { window.clearTimeout(timer); }
      if (!r.ok) { var e1 = new Error('http'); e1.cat = 'server'; throw e1; }
      return r.json();
    }, function (err) {
      if (timer) { window.clearTimeout(timer); }
      err.cat = err && err.name === 'AbortError' ? 'timeout' : 'network';
      throw err;
    }).then(function (j) {
      if (j && (j.ok === true || j.result === 'success')) { return j; }
      var e2 = new Error((j && j.error) || 'rejected');
      e2.cat = j && j.error === 'rate_limited' ? 'rate_limited' : (j && j.error === 'invalid' ? 'validation' : 'server');
      throw e2;
    }, function (err) {
      if (!err.cat) { err.cat = 'server'; }
      throw err;
    });
  }
  function freshState() { return { sid: newSid(), started: false, failed: false, shownAt: Date.now() }; }
  function initForm(form) {
    var kind = form.getAttribute('data-kind');
    form._state = freshState();
    var status = $('.form-status', form);
    form.addEventListener('focusin', function () {
      var s = form._state;
      if (!s.started) { s.started = true; track('demo_form_start', { form_id: form.id, form_kind: kind }); }
    });
    form.addEventListener('input', function (e) {
      var s = form._state;
      if (s.failed) { s.sid = newSid(); s.failed = false; }
      if (e.target && e.target.name) { setErr(form, e.target.name, ''); }
    });
    if (form.elements.date) { form.elements.date.min = todayLocal(); }
    var whenWrap = $('[data-when-for]', form);
    if (whenWrap && form.elements.topic) {
      form._syncWhen = function () {
        var on = form.elements.topic.value === whenWrap.getAttribute('data-when-for');
        whenWrap.hidden = !on;
        ['date', 'time'].forEach(function (n) {
          var el = form.elements[n];
          if (!el) { return; }
          el.disabled = !on;
          if (!on) { el.value = ''; el.removeAttribute('aria-invalid'); setErr(form, n, ''); }
        });
      };
      form.elements.topic.addEventListener('change', form._syncWhen);
      form._syncWhen();
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (status) { status.textContent = ''; }
      var v = validate(form, kind);
      Array.prototype.forEach.call(form.elements, function (el) { if (el.name) { setErr(form, el.name, v.errs[el.name] || ''); } });
      var keys = Object.keys(v.errs);
      if (keys.length) {
        track('demo_form_error', { form_id: form.id, error_category: 'validation' });
        if (status) { status.textContent = 'Please fix the highlighted fields.'; }
        form.elements[keys[0]].focus();
        return;
      }
      var a = attribution();
      var state = form._state;
      var val = function (n) { return form.elements[n] ? String(form.elements[n].value || '').trim() : ''; };
      var payload = {
        type: kind, name: val('name'), email: val('email'), phone: v.phone || '', company: val('company'), use_case: val('use_case'),
        volume: val('volume'), message: val('message'), topic: val('topic'), date: val('date'), time: val('time'),
        page: window.location.pathname, landing: a.landing, referrer: a.referrer,
        utm_source: a.utm_source, utm_medium: a.utm_medium, utm_campaign: a.utm_campaign, utm_content: a.utm_content, utm_term: a.utm_term,
        sid: state.sid, elapsed: String(Date.now() - state.shownAt), hp: val('website')
      };
      if (!CFG.endpoint) { if (status) { status.textContent = 'This form is not available right now. Please try again later.'; } return; }
      lock(form, true);
      send(payload).then(function () {
        lock(form, false);
        track('demo_form_submit', { form_id: form.id, form_kind: kind, lead_source_category: sourceCategory(a) });
        var box = form.closest('.modal, .formcard') || form.parentNode;
        var body = $('.form-body', box);
        var done = $('.form-success', box);
        if (done) {
          var p = $('[data-success-text]', done);
          if (p) { p.textContent = KIND_COPY[kind] || KIND_COPY.contact; }
          if (body) { body.hidden = true; }
          done.hidden = false;
          var h = $('[tabindex="-1"]', done);
          if (h) { h.focus(); }
        }
      }).catch(function (err) {
        lock(form, false);
        state.failed = true;
        track('demo_form_error', { form_id: form.id, error_category: err.cat || 'server' });
        if (status) {
          status.textContent = err.cat === 'rate_limited'
            ? 'We are receiving a lot of requests right now. Please try again in a few minutes.'
            : 'We could not confirm that your request was received. Please check your connection and try again.';
        }
      });
    });
  }
  $all('.lead-form').forEach(function (f) { initForm(f); });

  /* ------------------------------------------------------------------ modals */
  var overlay = $('#modal-overlay');
  var pageEl = $('#page');
  var lastTrigger = null;
  var activeModal = null;
  function focusables(m) {
    return $all('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])', m).filter(function (el) {
      return !el.closest('.hp') && !el.closest('[hidden]') && el.type !== 'hidden' && el.offsetParent !== null;
    });
  }
  function openModal(kind, trigger) {
    var m = doc.getElementById('modal-' + kind);
    if (!m || !overlay) { return false; }
    $all('.modal', overlay).forEach(function (x) { x.classList.remove('active'); });
    var form = $('.lead-form', m);
    var done = $('.form-success', m);
    var mbody = $('.form-body', m);
    if (mbody) { mbody.hidden = false; }
    if (form) {
      form.reset();
      $all('[aria-invalid]', form).forEach(function (el) { el.removeAttribute('aria-invalid'); });
      $all('.err', form).forEach(function (el) { el.textContent = ''; });
      var st = $('.form-status', form);
      if (st) { st.textContent = ''; }
      if (form.elements.date) { form.elements.date.min = todayLocal(); }
      form._state = freshState();
      lock(form, false);
    }
    if (done) { done.hidden = true; }
    lastTrigger = trigger || doc.activeElement;
    m.classList.add('active');
    overlay.classList.add('open');
    root.classList.add('modal-open');
    if (pageEl) { pageEl.setAttribute('inert', ''); }
    activeModal = m;
    var first = form ? focusables(form)[0] : focusables(m)[0];
    window.setTimeout(function () { if (first) { first.focus(); } }, 40);
    return true;
  }
  function closeModal() {
    if (!activeModal) { return; }
    activeModal.classList.remove('active');
    overlay.classList.remove('open');
    root.classList.remove('modal-open');
    if (pageEl) { pageEl.removeAttribute('inert'); }
    activeModal = null;
    if (lastTrigger && doc.body.contains(lastTrigger) && lastTrigger.focus) { lastTrigger.focus(); }
  }
  doc.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-open]') : null;
    if (t) {
      var kind = t.getAttribute('data-open');
      var inline = doc.getElementById('form-contact');
      if (inline) {
        e.preventDefault();
        setMenu(false);
        var sel = inline.elements.topic;
        if (sel) { sel.value = kind; if (inline._syncWhen) { inline._syncWhen(); } }
        inline.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        window.setTimeout(function () { if (inline.elements.name) { inline.elements.name.focus({ preventScroll: true }); } }, 350);
        return;
      }
      if (openModal(kind, t)) { e.preventDefault(); setMenu(false); }
      return;
    }
    if (e.target.closest && e.target.closest('[data-close]')) { closeModal(); return; }
    if (e.target === overlay) { closeModal(); }
  });
  doc.addEventListener('keydown', function (e) {
    if (activeModal) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
      if (e.key === 'Tab') {
        var f = focusables(activeModal);
        if (!f.length) { return; }
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (doc.activeElement === first || !activeModal.contains(doc.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (doc.activeElement === last || !activeModal.contains(doc.activeElement))) { e.preventDefault(); first.focus(); }
      }
      return;
    }
    if (e.key === 'Escape') {
      var o = $('.nav-item.open');
      if (o) { closeSubs(); var b = $('.nav-btn', o); if (b) { b.focus(); } return; }
      if (navList && navList.classList.contains('open')) { setMenu(false); if (burger) { burger.focus(); } }
    }
  });

  /* contact page: preselect topic from ?topic= */
  var cf = doc.getElementById('form-contact');
  if (cf && cf.elements.topic) {
    var tp = new URLSearchParams(window.location.search).get('topic');
    if (tp && Array.prototype.some.call(cf.elements.topic.options, function (o) { return o.value === tp; })) { cf.elements.topic.value = tp; if (cf._syncWhen) { cf._syncWhen(); } }
  }
})();
