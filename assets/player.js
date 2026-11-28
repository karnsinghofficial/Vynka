/* Vynka AI call player
   The hero pill and the card controls share one audio element and one timestamped transcript.
   Nothing here is needed to hear the call. Without this script the card shows the browser's own audio controls, the transcript is plain
   text and the pill is a link to the card. The audio is not fetched until someone presses play or jumps to a point in it.
   Analytics events carry no personal data: call_recording_play, call_recording_progress (25, 50, 75), call_recording_complete and call_recording_error. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var card = doc.querySelector('[data-rec]');
  var audio = card ? card.querySelector('audio') : null;
  if (!card || !audio || typeof audio.play !== 'function') { return; }

  var mm = window.matchMedia ? window.matchMedia.bind(window) : null;
  var reduce = !!(mm && mm('(prefers-reduced-motion: reduce)').matches);
  var recId = card.getAttribute('data-id') || 'call';
  var total = parseFloat(card.getAttribute('data-dur')) || 0;
  function $(sel) { return card.querySelector(sel); }
  var playBtn = $('.rc-play'), wave = $('.rc-wave'), cur = $('.rc-cur'), speedBtn = $('.rc-speed'), msg = $('.rc-msg'), box = $('.rc-trbox');
  var skipBtns = [].slice.call(card.querySelectorAll('.rc-skip'));
  var titleEl = card.querySelector('.c-title span');
  var excerpt = $('.rc-excerpt'), fullTranscript = $('.rc-full');
  var previewTools = $('.rc-preview-tools'), previewToggle = $('.rc-preview-toggle');
  if (!wave) { return; }

  function track(name, params) {
    if (window.vynkaTrack) { try { window.vynkaTrack(name, params); } catch (e) { /* analytics must never break the player */ } }
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function mmss(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + pad(s % 60); }
  function dur() { var d = audio.duration; return (isFinite(d) && d > 0) ? d : total; }
  function totalText() { return mmss(Math.round(dur())); }

  /* ------------------------------------------------------------------ the controls start hidden: the script reveals them and retires the plain audio element */
  [].forEach.call(card.querySelectorAll('.rc-player [hidden]'), function (el) { el.hidden = false; });
  audio.removeAttribute('controls');
  audio.controls = false;
  audio.hidden = true;
  audio.preload = 'none';
  card.classList.add('rc-live');
  wave.removeAttribute('aria-hidden');
  wave.setAttribute('role', 'slider');
  wave.setAttribute('tabindex', '0');
  wave.setAttribute('aria-label', 'Seek through the recorded call');
  wave.setAttribute('aria-valuemin', '0');
  wave.setAttribute('aria-valuemax', String(Math.round(total)));
  wave.setAttribute('aria-valuenow', '0');
  wave.setAttribute('aria-valuetext', '0:00 of ' + mmss(Math.round(total)));
  var tip = doc.createElement('span');
  tip.className = 'rc-tip';
  tip.setAttribute('aria-hidden', 'true');
  wave.appendChild(tip);
  try { audio.preservesPitch = true; audio.webkitPreservesPitch = true; audio.mozPreservesPitch = true; } catch (e) { /* older browsers */ }

  /* the pills in the page (a link to the card without this script) become play/pause buttons */
  var pills = [].slice.call(doc.querySelectorAll('[data-hear]')).map(function (el) {
    var sub = el.querySelector('.hear-sub');
    return { el: el, sub: sub, idle: sub ? sub.textContent : '' };
  });

  /* each transcript time becomes a button that jumps there */
  var rows = [].slice.call(card.querySelectorAll('.rl[data-t]')).map(function (li) {
    var tm = li.querySelector('time.rl-t');
    if (tm) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'rl-t';
      b.textContent = tm.textContent;
      b.setAttribute('aria-label', 'Play from ' + tm.textContent);
      li.replaceChild(b, tm);
    }
    return { el: li, t: parseFloat(li.getAttribute('data-t')), e: parseFloat(li.getAttribute('data-e')), who: li.classList.contains('agent') ? 'agent' : (li.classList.contains('caller') ? 'caller' : '') };
  });

  /* ------------------------------------------------------------------ state */
  var st = { playing: false, dragging: false, sec: -1, p: -1, key: '', lastT: 0, ended: false };
  var pending = null;            // a jump asked for before the audio had loaded
  var tracked = false;           // play event sent for this listen
  var marks = { 25: false, 50: false, 75: false };
  var userScrollAt = 0;          // when the visitor last scrolled the transcript themselves
  var raf = 0;
  var inView = true;
  var hasStarted = false;
  var previewIndex = Math.max(0, rows.findIndex(function (row) { return row.who === 'caller'; }));
  var previewPaused = reduce;
  var previewTimer = 0;

  function showTurns(index, active) {
    if (!excerpt || !rows.length) { return; }
    var fragment = doc.createDocumentFragment();
    for (var n = Math.max(0, index - 2); n <= Math.max(0, index); n++) {
      var row = rows[n], turn = doc.createElement('p');
      turn.className = 'rc-turn ' + row.who;
      if (n === active) { turn.classList.add('current'); }
      var speaker = doc.createElement('strong');
      speaker.textContent = row.el.querySelector('.who').textContent;
      turn.appendChild(speaker);
      turn.appendChild(row.el.querySelector('.say').cloneNode(true));
      fragment.appendChild(turn);
    }
    excerpt.replaceChildren(fragment);
    excerpt.scrollTop = excerpt.scrollHeight;
  }

  // The silent preview only advances text. The audio element stays at its original position.
  function schedulePreview() {
    window.clearTimeout(previewTimer);
    if (!rows.length || hasStarted || previewPaused || doc.hidden || !inView) { return; }
    var row = rows[previewIndex];
    var delay = clamp((row.e - row.t) * 1000, 2600, 8500);
    previewTimer = window.setTimeout(function () {
      previewIndex = (previewIndex + 1) % rows.length;
      showTurns(previewIndex, previewIndex);
      schedulePreview();
    }, delay);
  }
  function takeOverPreview() {
    if (hasStarted) { return; }
    hasStarted = true;
    window.clearTimeout(previewTimer);
    if (previewTools) {
      if (doc.activeElement === previewToggle && playBtn) { playBtn.focus({ preventScroll: true }); }
      previewTools.hidden = true;
    }
    if (excerpt) { excerpt.setAttribute('aria-label', 'Current transcript lines'); }
  }
  if (previewTools && previewToggle && rows.length) {
    previewTools.hidden = false;
    previewToggle.textContent = previewPaused ? 'Start preview' : 'Pause preview';
    previewToggle.addEventListener('click', function () {
      previewPaused = !previewPaused;
      previewToggle.textContent = previewPaused ? 'Resume preview' : 'Pause preview';
      schedulePreview();
    });
    showTurns(previewIndex, previewIndex);
  }

  function setPos(t) {
    var d = dur(), p = d ? clamp(t / d, 0, 1) : 0;
    if (Math.abs(p - st.p) >= 0.0008 || p === 0 || p === 1) {
      st.p = p;
      var v = p.toFixed(4);
      card.style.setProperty('--p', v);
      for (var i = 0; i < pills.length; i++) { pills[i].el.style.setProperty('--p', v); }
    }
    var sec = st.ended ? Math.round(d) : Math.floor(t);
    if (sec !== st.sec) {
      st.sec = sec;
      if (cur) { cur.textContent = mmss(sec); }
      wave.setAttribute('aria-valuenow', String(sec));
      wave.setAttribute('aria-valuetext', mmss(sec) + ' of ' + totalText());
      for (var j = 0; j < pills.length; j++) {
        if (pills[j].sub) { pills[j].sub.textContent = (t >= 1 || st.playing) ? mmss(sec) + ' / ' + totalText() : pills[j].idle; }
      }
      card.classList.toggle('started', t >= 0.2);
      for (var m = 0; m < pills.length; m++) { pills[m].el.classList.toggle('started', t >= 0.2); }
    }
    line(t);
  }

  function lastStarted(t) {
    var lo = 0, hi = rows.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (rows[mid].t <= t + 0.05) { ans = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return ans;
  }
  function line(t) {
    if (!rows.length || !hasStarted) { return; }
    var i = lastStarted(t);
    var a = (i >= 0 && t <= rows[i].e + 0.35) ? i : -1;     // between two turns nothing is "now" and the last line becomes "past"
    var key = i + ':' + a;
    if (key === st.key) { return; }
    st.key = key;
    showTurns(i, a);
    for (var k = 0; k < rows.length; k++) {
      var el = rows[k].el;
      if (k === a) { el.classList.add('on'); el.setAttribute('aria-current', 'true'); } else { el.classList.remove('on'); el.removeAttribute('aria-current'); }
      el.classList.toggle('past', k <= i && k !== a);
    }
    if (a >= 0 && rows[a].who) { card.setAttribute('data-who', rows[a].who); } else { card.removeAttribute('data-who'); }
    if (a >= 0) { follow(rows[a].el); }
  }
  /* keep the line being spoken in view inside the transcript box, never moving the page, and leave it alone while the visitor scrolls it themselves */
  function follow(el) {
    if (!box || (fullTranscript && !fullTranscript.open) || Date.now() - userScrollAt < 4000) { return; }
    var top = clamp(el.offsetTop - (box.clientHeight - el.offsetHeight) / 2, 0, Math.max(0, box.scrollHeight - box.clientHeight));
    if (Math.abs(box.scrollTop - top) < 4) { return; }
    if (box.scrollTo) { box.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' }); } else { box.scrollTop = top; }
  }
  if (box) {
    ['wheel', 'touchstart', 'pointerdown'].forEach(function (n) { box.addEventListener(n, function () { userScrollAt = Date.now(); }, { passive: true }); });
    box.addEventListener('keydown', function (e) {
      if (/^(Arrow|Page|Home$|End$)/.test(e.key)) { userScrollAt = Date.now(); }
    });
  }
  if (fullTranscript) {
    fullTranscript.addEventListener('toggle', function () {
      if (!fullTranscript.open || !hasStarted) { return; }
      var index = lastStarted(curTime());
      if (index >= 0) { userScrollAt = 0; follow(rows[index].el); }
    });
  }

  /* ------------------------------------------------------------------ play, pause, jump */
  function setPlaying(on) {
    st.playing = on;
    card.classList.toggle('is-playing', on);
    root.classList.toggle('rec-on', on);
    if (playBtn) { playBtn.setAttribute('aria-label', on ? 'Pause the recorded call' : st.ended ? 'Replay the recorded call' : 'Play the recorded call'); }
    pills.forEach(function (o) { o.el.classList.toggle('is-playing', on); o.el.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    if (on) { loop(); } else { setPos(curTime()); }
  }
  function waiting(on) {
    card.classList.toggle('is-wait', on);
    pills.forEach(function (o) { o.el.classList.toggle('is-wait', on); });
  }
  function curTime() { return pending !== null ? pending : audio.currentTime; }

  function play(where) {
    if (msg) { msg.textContent = ''; }
    var pr;
    try { pr = audio.play(); } catch (e) { fail(); return; }
    if (pr && typeof pr.then === 'function') {
      pr.then(null, function (err) {
        if (err && err.name === 'AbortError') { return; }      // paused again before it started
        if (err && err.name === 'NotAllowedError') { setPlaying(false); return; }
        fail();
      });
    }
    if (!tracked) {
      tracked = true;
      track('call_recording_play', { rec_id: recId, rec_location: where || 'section' });
    }
  }
  function pause() { try { audio.pause(); } catch (e) { /* nothing to do */ } }
  function toggle(where) { if (st.playing) { pause(); } else { play(where); } }

  function seek(t) {
    var d = dur();
    t = clamp(t, 0, d ? Math.max(0, d - 0.05) : t);
    userScrollAt = 0;
    st.ended = false;
    takeOverPreview();
    if (audio.readyState >= 1) {
      try { audio.currentTime = t; pending = null; } catch (e) { pending = t; }
    } else {
      pending = t;
      if (audio.preload === 'none') { audio.preload = 'auto'; }
      // nothing is loading yet (the audio waits for a press of play): ask for the start of the file so the jump can land
      if (audio.networkState === 1 && audio.paused) { try { audio.load(); } catch (e) { /* the jump lands on play */ } }
    }
    st.lastT = t;
    setPos(t);
  }
  audio.addEventListener('loadedmetadata', function () {
    if (pending !== null) { try { audio.currentTime = pending; } catch (e) { /* ignore */ } pending = null; }
    wave.setAttribute('aria-valuemax', String(Math.round(dur())));
    setPos(audio.currentTime);
  });

  function fail() {
    setPlaying(false);
    waiting(false);
    if (msg) { msg.textContent = 'The recording could not be played. Check your connection and try again.'; }
    track('call_recording_error', { rec_id: recId });
  }

  /* the screen is redrawn from the audio clock: smooth while it is visible, a few times a second when it is not */
  function loop() {
    if (raf) { return; }
    var step = function () {
      raf = 0;
      if (!st.playing || doc.hidden || !inView) { return; }
      if (!st.dragging) { progress(audio.currentTime); setPos(audio.currentTime); }
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
  }
  function progress(t) {
    var d = dur();
    if (!d) { return; }
    if (Math.abs(t - st.lastT) < 1.5) {      // only count listening, not a jump forward
      var before = st.lastT / d * 100, now = t / d * 100;
      [25, 50, 75].forEach(function (m) {
        if (!marks[m] && before < m && now >= m) { marks[m] = true; track('call_recording_progress', { rec_id: recId, rec_percent: m }); }
      });
    }
    st.lastT = t;
  }

  audio.addEventListener('play', function () {
    takeOverPreview();
    st.ended = false;
    st.key = '';
    setPos(curTime());
    setPlaying(true);
  });
  audio.addEventListener('playing', function () { waiting(false); });
  audio.addEventListener('pause', function () { if (!audio.ended) { setPlaying(false); } waiting(false); });
  audio.addEventListener('waiting', function () { if (st.playing) { waiting(true); } });
  audio.addEventListener('canplay', function () { waiting(false); });
  audio.addEventListener('timeupdate', function () {
    if (!raf && !st.dragging && pending === null) { progress(audio.currentTime); setPos(audio.currentTime); }
  });
  audio.addEventListener('ended', function () {
    track('call_recording_complete', { rec_id: recId });
    st.ended = true;
    tracked = false;
    marks = { 25: false, 50: false, 75: false };
    setPlaying(false);
    st.lastT = 0;
  });
  // with <source> children the error is raised on the source, which does not bubble, so listen while it travels down
  audio.addEventListener('error', fail, true);
  doc.addEventListener('visibilitychange', function () {
    schedulePreview();
    if (!doc.hidden && st.playing) { loop(); }
  });
  if ('IntersectionObserver' in window) {
    var seen = [];
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var k = seen.indexOf(e.target);
        if (e.isIntersecting && k < 0) { seen.push(e.target); }
        if (!e.isIntersecting && k >= 0) { seen.splice(k, 1); }
      });
      inView = seen.length > 0;
      schedulePreview();
      if (inView && st.playing) { loop(); }
    });
    inView = false;
    io.observe(card);
    pills.forEach(function (o) { io.observe(o.el); });
  }

  /* ------------------------------------------------------------------ the waveform is a slider: click or drag, or use the keyboard */
  function timeAt(e) {
    var r = wave.getBoundingClientRect();
    return clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1) * dur();
  }
  wave.addEventListener('pointerdown', function (e) {
    if (e.button) { return; }
    st.dragging = true;
    wave.classList.add('drag');
    try { wave.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    try { wave.focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    setPos(timeAt(e));
    e.preventDefault();
  });
  wave.addEventListener('pointermove', function (e) {
    if (st.dragging) { setPos(timeAt(e)); }
    if (e.pointerType === 'mouse' || st.dragging) {
      var r = wave.getBoundingClientRect(), x = clamp(e.clientX - r.left, 0, r.width);
      tip.style.left = x + 'px';
      tip.textContent = mmss(x / Math.max(1, r.width) * dur());
      wave.classList.add('hv');
    }
  });
  wave.addEventListener('pointerleave', function () { if (!st.dragging) { wave.classList.remove('hv'); } });
  function endDrag(e, commit) {
    if (!st.dragging) { return; }
    st.dragging = false;
    wave.classList.remove('drag');
    if (e.pointerType !== 'mouse') { wave.classList.remove('hv'); }
    try { wave.releasePointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    if (commit) {
      seek(timeAt(e));
      if (!st.playing) { play('section'); }
    } else {
      setPos(curTime());
    }
  }
  wave.addEventListener('pointerup', function (e) { endDrag(e, true); });
  wave.addEventListener('pointercancel', function (e) { endDrag(e, false); });
  wave.addEventListener('keydown', function (e) {
    var k = e.key, step = 0;
    if (k === 'ArrowRight' || k === 'ArrowUp') { step = 5; }
    else if (k === 'ArrowLeft' || k === 'ArrowDown') { step = -5; }
    else if (k === 'PageUp') { step = 15; }
    else if (k === 'PageDown') { step = -15; }
    else if (k === 'Home') { e.preventDefault(); seek(0); return; }
    else if (k === 'End') { e.preventDefault(); seek(dur() - 0.5); return; }
    else if (k === ' ' || k === 'k') { e.preventDefault(); toggle('section'); return; }
    else { return; }
    e.preventDefault();
    seek(curTime() + step);
  });

  /* ------------------------------------------------------------------ buttons */
  if (playBtn) { playBtn.addEventListener('click', function () { toggle('section'); }); }
  skipBtns.forEach(function (b) {
    b.addEventListener('click', function () { seek(curTime() + (parseFloat(b.getAttribute('data-skip')) || 0)); });
  });
  if (speedBtn) {
    var speeds = [1, 1.25, 1.5, 0.75], si = 0;
    speedBtn.addEventListener('click', function () {
      si = (si + 1) % speeds.length;
      var r = speeds[si];
      audio.defaultPlaybackRate = r;
      audio.playbackRate = r;
      speedBtn.textContent = r + '×';
      speedBtn.setAttribute('aria-label', 'Playback speed ' + r + ' times. Press to change');
    });
  }
  pills.forEach(function (o) {
    o.el.setAttribute('role', 'button');
    o.el.setAttribute('aria-pressed', 'false');
    o.el.addEventListener('click', function (e) { e.preventDefault(); toggle(o.el.getAttribute('data-loc') || 'hero'); });
    o.el.addEventListener('keydown', function (e) { if (e.key === ' ') { e.preventDefault(); toggle(o.el.getAttribute('data-loc') || 'hero'); } });
  });
  if (box) {
    box.addEventListener('click', function (e) {
      var li = e.target.closest ? e.target.closest('.rl[data-t]') : null;
      if (!li) { return; }
      var sel = window.getSelection ? String(window.getSelection()) : '';
      if (sel && !e.target.closest('button')) { return; }   // the visitor is selecting words, not jumping
      seek(parseFloat(li.getAttribute('data-t')) + 0.02);
      if (!st.playing) { play('transcript'); }
    });
  }

  /* lock screen and headset buttons on phones */
  if ('mediaSession' in navigator && window.MediaMetadata) {
    try {
      var ms = navigator.mediaSession;
      ms.metadata = new window.MediaMetadata({ title: titleEl ? titleEl.textContent : 'Recorded AI call', artist: 'Vynka AI assistant', album: 'Vynka AI' });
      ms.setActionHandler('play', function () { play('media-key'); });
      ms.setActionHandler('pause', pause);
      ms.setActionHandler('seekbackward', function () { seek(curTime() - 10); });
      ms.setActionHandler('seekforward', function () { seek(curTime() + 10); });
      ms.setActionHandler('seekto', function (d) { if (d && typeof d.seekTime === 'number') { seek(d.seekTime); } });
    } catch (e) { /* not supported everywhere */ }
  }

  setPos(0);
  schedulePreview();
})();
