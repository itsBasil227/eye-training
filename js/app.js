/* التنقل بين الشاشات وحلقة الرسم. */
(function () {
  var ET = (window.ET = window.ET || {});
  var cfg = ET.config;
  var pc = cfg.pursuit;
  var mc = cfg.mot;
  var DEBUG = /[?&#]debug\b/.test(location.search + location.hash);

  var store = ET.storage.createStore(ET.storage.browserBackend());
  var breakTimer = ET.stats.createBreakTimer(cfg.safety.breakAfter, cfg.safety.restReset);
  var lastTrainEnd = 0; // performance.now() عند آخر خروج من التمرين

  var state = {
    screen: 'home',
    mode: 'pursuit',
    path: pc.defaultPath,
    duration: pc.durations[0] * 60 // ثانية
  };

  function $(id) { return document.getElementById(id); }

  // ---------- الإعدادات ----------
  function settings() {
    var s = store.getSettings();
    var factor = cfg.settings.sizes[s.size] || 1;
    var maxSpeed = s.maxSpeed || pc.maxSpeed;
    var manual = Math.min(Math.max(s.manualSpeed || 200, cfg.settings.manualSpeedMin), maxSpeed);
    return {
      size: s.size in cfg.settings.sizes ? s.size : 'medium',
      maxSpeed: maxSpeed,
      speedMode: s.speedMode === 'manual' ? 'manual' : 'auto',
      manualSpeed: manual,
      targetRadius: Math.round(pc.targetRadius * factor),
      ballRadius: Math.round(mc.ballRadius * factor)
    };
  }

  // ---------- الشاشات ----------
  function showScreen(name) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.toggle('active', screens[i].id === 'screen-' + name);
    }
    state.screen = name;
  }

  function buildOptions(boxId, items, isSelected, onPick) {
    var box = $(boxId);
    box.innerHTML = '';
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.className = 'opt' + (isSelected(it.value) ? ' selected' : '');
      b.textContent = it.label;
      b.addEventListener('click', function () {
        onPick(it.value);
        var all = box.querySelectorAll('.opt');
        for (var i = 0; i < all.length; i++) all[i].classList.toggle('selected', all[i] === b);
      });
      box.appendChild(b);
    });
  }

  var MODE_NAMES = { pursuit: 'المتابعة', mot: 'تتبع عدة أهداف', relief: 'إراحة العين' };

  var HELP = {
    pursuit: [
      'دائرة تتحرك على الشاشة، وبداخلها حلقة صغيرة. ثبّت نظرك عليها وتابعها بعينك.',
      'لما تنفتح الحلقة للحظة، اضغط السهم باتجاه الفتحة (⁦↑ ↓ ← →⁩).'
    ],
    relief: [
      'تمارين هادئة لإراحة العين بين الجلسات: رمش، نظر بعيد، حركة بطيئة، وتغميض. حوالي ' + Math.round(new ET.relief.ReliefSession(cfg.relief.steps, cfg.relief.introTime).totalTime() / 60) + ' دقائق.',
      'اتبع التعليمات على الشاشة. Enter ينقلك للتمرين التالي.'
    ],
    mot: [
      'تتميز بعض الدوائر لثانيتين، ثم تتشابه كلها وتتحرك ' + mc.moveTime + ' ثوانٍ. تابع المميزة بعينك.',
      'لما تتوقف، اضغط بالماوس على الدوائر الأصلية. الجلسة ' + mc.rounds + ' جولات.'
    ]
  };

  function buildHome() {
    buildOptions('mode-options', [
      { value: 'pursuit', label: MODE_NAMES.pursuit },
      { value: 'mot', label: MODE_NAMES.mot },
      { value: 'relief', label: MODE_NAMES.relief }
    ], function (v) { return v === state.mode; }, function (v) {
      state.mode = v;
      updateModeFields();
    });

    buildOptions('path-options',
      pc.paths.map(function (p) { return { value: p, label: ET.pursuit.pathNames[p] || p }; }),
      function (v) { return v === state.path; },
      function (v) { state.path = v; });

    var durs = pc.durations.map(function (m) { return { value: m * 60, label: m + (m === 1 ? ' دقيقة' : ' دقائق') }; });
    if (DEBUG) durs.unshift({ value: 20, label: '20 ثانية (اختبار)' });
    buildOptions('duration-options', durs,
      function (v) { return v === state.duration; },
      function (v) { state.duration = v; });

    buildSpeedControl();
    updateModeFields();
    $('storage-warning').classList.toggle('hidden', store.available());
  }

  // سرعة الكور: تلقائي (حسب المستوى) أو يدوي بقيمة ثابتة
  function buildSpeedControl() {
    var st = settings();
    buildOptions('speed-mode-options', [
      { value: 'auto', label: 'تلقائي حسب المستوى' },
      { value: 'manual', label: 'يدوي' }
    ], function (v) { return v === st.speedMode; }, function (v) {
      store.setSettings({ speedMode: v });
      $('speed-manual').classList.toggle('hidden', v !== 'manual');
    });
    var r = $('manual-speed');
    r.min = cfg.settings.manualSpeedMin;
    r.max = st.maxSpeed;
    r.step = cfg.settings.manualSpeedStep;
    r.value = st.manualSpeed;
    $('manual-speed-value').textContent = st.manualSpeed + ' بكسل/ث';
    $('speed-manual').classList.toggle('hidden', st.speedMode !== 'manual');
  }

  function updateModeFields() {
    var p = state.mode === 'pursuit';
    $('field-path').classList.toggle('hidden', !p);
    $('field-duration').classList.toggle('hidden', !p);
    $('field-speed').classList.toggle('hidden', state.mode === 'relief');
    $('how').textContent = HELP[state.mode][0];
  }

  function showHome(msg) {
    buildSpeedControl();
    $('home-msg').textContent = msg || '';
    $('home-msg').classList.toggle('hidden', !msg);
    showScreen('home');
  }

  function showHelp(msg) {
    $('help-title').textContent = 'طريقة ' + MODE_NAMES[state.mode];
    $('help-line1').textContent = HELP[state.mode][0];
    $('help-line2').textContent = HELP[state.mode][1];
    $('help-msg').textContent = msg || '';
    $('help-msg').classList.toggle('hidden', !msg);
    showScreen('help');
  }

  // ---------- الحلقة الزمنية ----------
  // تعتمد على الزمن الفعلي بين الإطارات؛ تُهمل الفترات الطويلة بحد أقصى.
  var loop = {
    running: false,
    paused: false,
    last: 0,
    rafId: 0,
    onFrame: null,
    start: function (onFrame) {
      this.onFrame = onFrame;
      this.running = true;
      this.paused = false;
      this.last = 0;
      this.rafId = requestAnimationFrame(tick);
    },
    stop: function () {
      this.running = false;
      cancelAnimationFrame(this.rafId);
    },
    setPaused: function (p) {
      this.paused = p;
      this.last = 0; // لا يُحسب وقت التوقف
    }
  };

  function tick(now) {
    if (!loop.running) return;
    var dt = 0;
    if (loop.last) dt = Math.min((now - loop.last) / 1000, cfg.loop.maxFrameDt);
    loop.last = now;
    loop.onFrame(loop.paused ? 0 : dt, now);
    loop.rafId = requestAnimationFrame(tick);
  }

  // ---------- التمرين ----------
  var canvas = $('stage');
  var ctx = canvas.getContext('2d');
  var view = { w: 0, h: 0, dpr: 1 };
  var run = null;

  function resizeCanvas() {
    view.dpr = window.devicePixelRatio || 1;
    view.w = canvas.clientWidth || window.innerWidth;
    view.h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    if (!run) return;
    if (run.kind === 'mot') run.session.setArea(view.w, view.h);
    else if (run.kind === 'pursuit') run.session.mover.setArea(view.w, view.h, run.radius + pc.edgePadding);
  }

  function startTraining(practice) {
    var kind = state.mode;
    var st = settings();
    var saved = store.getLevel(kind);
    var fixedSpeed = st.speedMode === 'manual' ? st.manualSpeed : null;
    var session;

    if (kind === 'mot') {
      session = new ET.mot.MotSession({
        balls: mc.balls, ballRadius: st.ballRadius, minGap: mc.minGap, edgePadding: mc.edgePadding,
        highlightTime: mc.highlightTime, moveTime: mc.moveTime, feedbackTime: mc.feedbackTime,
        rounds: practice ? cfg.practice.motRounds : mc.rounds,
        maxSpeed: st.maxSpeed,
        fixedSpeed: fixedSpeed,
        difficulty: new ET.difficulty.MotDifficulty(cfg.difficulty.mot, saved || undefined)
      });
    } else {
      session = new ET.pursuit.PursuitSession({
        path: state.path,
        speed: Math.min(cfg.difficulty.pursuit.speedAtMin, st.maxSpeed),
        maxSpeed: st.maxSpeed,
        fixedSpeed: fixedSpeed,
        duration: practice ? cfg.practice.pursuitSeconds : state.duration,
        symbol: pc.symbol,
        difficulty: new ET.difficulty.PursuitDifficulty(cfg.difficulty.pursuit, saved || undefined)
      });
    }

    // الراحة منذ آخر تمرين تُحسب للاستراحة
    if (lastTrainEnd) breakTimer.rest((performance.now() - lastTrainEnd) / 1000);

    showScreen('train');
    canvas.classList.remove('picking');
    run = {
      kind: kind,
      practice: !!practice,
      radius: st.targetRadius,
      duration: state.duration,
      fixedSpeed: fixedSpeed,
      session: session,
      countdown: pc.countdown,
      pausedAt: 0,
      dbg: { fpsFrames: 0, fpsTime: 0, fps: 0 }
    };
    $('practice-badge').classList.toggle('hidden', !practice);
    resizeCanvas();
    setPaused(false);
    setTrainUi(kind);
    loop.start(frame);
    $('debug').classList.toggle('hidden', !DEBUG);
  }

  // ---------- إراحة العين ----------
  function startRelief() {
    showScreen('train');
    canvas.classList.remove('picking');
    run = {
      kind: 'relief',
      session: new ET.relief.ReliefSession(cfg.relief.steps, cfg.relief.introTime),
      countdown: 0,
      pausedAt: 0,
      dbg: { fpsFrames: 0, fpsTime: 0, fps: 0 }
    };
    $('practice-badge').classList.add('hidden');
    setTrainUi('relief');
    resizeCanvas();
    setPaused(false);
    loop.start(frame);
    $('debug').classList.add('hidden');
  }

  function setTrainUi(kind) {
    var relief = kind === 'relief';
    $('relief-ui').classList.toggle('hidden', !relief);
    $('train-hint').textContent = relief
      ? 'Space إيقاف مؤقت · Enter التالي · Esc خروج'
      : 'Space إيقاف مؤقت · Esc خروج';
  }

  // صوت هادئ قصير (للتمارين اللي تكون فيها العين بعيدة عن الشاشة)
  var audioCtx = null;
  function playTone() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
      o.type = 'sine';
      o.frequency.value = 528;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(cfg.relief.toneVolume, t + 0.08);
      g.gain.linearRampToValueAtTime(0, t + 0.9);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + 1);
    } catch (e) { /* بدون صوت إذا لم يكن متاحًا */ }
  }

  function reliefFrame(dt) {
    var s = run.session;
    var ended = s.update(dt);
    if (ended && ended.tone) playTone();
    if (s.done) {
      stopTraining();
      breakTimer.rest(cfg.safety.restReset); // التمارين تُحسب استراحة
      showHome('انتهت تمارين الإراحة.');
      return;
    }
    drawRelief(s);
  }

  function drawRelief(s) {
    var st = s.step(), c = cfg.colors;
    var running = s.phase === 'run';
    var t = running ? s.t : 0;
    var top = 190, bottom = view.h - 50;
    var cx = view.w / 2, cy = (top + bottom) / 2;
    var ax = Math.max(0, view.w / 2 - 60), ay = Math.max(0, (bottom - top) / 2 - 30);

    $('relief-step').textContent = 'تمرين ' + (s.index + 1) + ' من ' + s.steps.length;
    $('relief-title').textContent = st.title;
    $('relief-text').textContent = st.text;
    $('relief-timer').textContent = running
      ? Math.ceil(s.remaining()) + ' ثانية'
      : 'يبدأ بعد ' + Math.max(1, Math.ceil(s.introTime - s.t));

    ctx.fillStyle = st.kind === 'closed' ? '#0f1115' : c.background;
    ctx.fillRect(0, 0, view.w, view.h);

    if (st.kind === 'blink') {
      var open = running ? ET.relief.blinkOpen(t, st.period) : 1;
      var r = Math.min(60, ay);
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.6, Math.max(2, r * open), 0, 0, Math.PI * 2);
      ctx.fillStyle = c.target;
      ctx.fill();
    } else if (st.kind === 'track') {
      var p = ET.relief.trackPoint(st.path, t, st.period);
      var a = st.path === 'circle' ? Math.min(ax, ay) : null;
      ctx.beginPath();
      ctx.arc(cx + p.x * (a || ax), cy + p.y * (a || ay), 14, 0, Math.PI * 2);
      ctx.fillStyle = c.target;
      ctx.fill();
    } else if (st.kind === 'nearfar' && running) {
      var near = ET.relief.nearFar(t, st.period) === 'near';
      ctx.fillStyle = '#c3cad3';
      ctx.font = '600 ' + (near ? 56 : 30) + 'px "Segoe UI", Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = 'rtl';
      ctx.fillText(near ? 'قريب' : 'بعيد', cx, cy);
    }
  }

  function stopTraining() {
    loop.stop();
    if (run && loop.paused && run.pausedAt) breakTimer.rest((performance.now() - run.pausedAt) / 1000);
    loop.setPaused(false);
    $('pause-overlay').classList.add('hidden');
    canvas.classList.remove('picking');
    lastTrainEnd = performance.now();
    var r = run;
    run = null;
    return r;
  }

  function exitTraining() {
    var r = stopTraining();
    if (r && r.practice) showHelp();
    else showHome();
  }

  function finishTraining() {
    var r = stopTraining();
    if (r.practice) {
      showHelp('انتهت التجربة ولم تُحسب. ابدأ التمرين لما تكون جاهز.');
      return;
    }
    // لا حساب نتائج: يُحفظ آخر مستوى فقط لتبدأ الجلسة التالية منه
    store.setLevel(r.kind, r.session.difficulty.level());
    showHome('انتهت الجلسة.');
  }

  // reason: 'user' | 'auto' | 'break'
  function setPaused(p, reason) {
    if (!run) return;
    if (p && !loop.paused) run.pausedAt = performance.now();
    if (!p && loop.paused && run.pausedAt) {
      breakTimer.rest((performance.now() - run.pausedAt) / 1000);
      run.pausedAt = 0;
    }
    loop.setPaused(p);
    $('pause-overlay').classList.toggle('hidden', !p);
    var brk = reason === 'break';
    $('pause-title').textContent = brk ? 'وقت استراحة' : 'متوقف مؤقتًا';
    $('pause-text').textContent = brk
      ? 'صار لك ' + Math.round(cfg.safety.breakAfter / 60) + ' دقائق تتمرن. أرح عينك: انظر لشيء بعيد ورمّش، أو جرّب "إراحة العين" من الرئيسية. اضغط Space لما تكون جاهز، أو Esc للخروج.'
      : 'اضغط Space للمتابعة، أو Esc للخروج.';
  }

  function frame(dt) {
    // التحقق من الحجم كل إطار (احتياط إذا لم يصل حدث resize)
    if (canvas.clientWidth !== view.w || canvas.clientHeight !== view.h ||
        (window.devicePixelRatio || 1) !== view.dpr) {
      resizeCanvas();
    }
    if (run.kind === 'relief') { reliefFrame(dt); return; }
    var s = run.session;
    if (run.countdown > 0) {
      run.countdown -= dt;
    } else {
      s.update(dt);
      if (s.done) { finishTraining(); return; }
      if (breakTimer.addActive(dt)) setPaused(true, 'break');
    }
    if (run.kind === 'mot') {
      canvas.classList.toggle('picking', s.phase === 'select');
      drawMot(s);
    } else {
      draw(s.mover.position(), s.visibleGap());
    }
    if (run.countdown > 0) drawCountdown(Math.ceil(run.countdown));
    if (DEBUG) updateDebug(dt);
  }

  var GAP_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

  function draw(pos, gapDir) {
    var r = run.radius;
    ctx.fillStyle = cfg.colors.background;
    ctx.fillRect(0, 0, view.w, view.h);

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fillStyle = cfg.colors.target;
    ctx.fill();

    // حلقة Landolt C: الفتحة بعرض سُمك الخط
    var R = r * 0.32;
    var w = Math.max(2, r * 0.12);
    ctx.lineWidth = w;
    ctx.strokeStyle = cfg.colors.ring;
    ctx.beginPath();
    if (gapDir) {
      var c = GAP_ANGLE[gapDir];
      var half = Math.asin(Math.min(1, w / 2 / R)) + 0.02;
      ctx.arc(pos.x, pos.y, R, c + half, c - half + Math.PI * 2);
    } else {
      ctx.arc(pos.x, pos.y, R, 0, Math.PI * 2);
    }
    ctx.stroke();
  }

  function drawMot(s) {
    var c = cfg.colors, f = s.field, r = f.r, cur = s.current;
    ctx.fillStyle = c.background;
    ctx.fillRect(0, 0, view.w, view.h);
    for (var i = 0; i < f.balls.length; i++) {
      var b = f.balls[i], fill = c.ball, ring = null;
      var tgt = s.isTarget(i), sel = s.isSelected(i);
      if (s.phase === 'highlight' && tgt) fill = c.highlight;
      else if (s.phase === 'select' && sel) fill = c.selected;
      else if (s.phase === 'feedback') {
        if (tgt) ring = c.correct;
        if (sel) fill = tgt ? c.correct : c.wrong;
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (ring) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, r + 5, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = ring;
        ctx.stroke();
      }
    }
    var msg = '';
    if (s.phase === 'highlight') msg = 'تابع الدوائر المميزة';
    else if (s.phase === 'select') msg = 'اختر ' + cur.targets.length + ' (' + cur.selected.length + '/' + cur.targets.length + ')';
    else if (s.phase === 'feedback') msg = '';
    ctx.fillStyle = '#8a929d';
    ctx.font = '15px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.direction = 'rtl';
    ctx.fillText(msg, view.w / 2, 14);
    ctx.fillStyle = '#4a525d';
    var total = s.o.rounds;
    ctx.fillText('جولة ' + Math.min(s.rounds.length + (s.phase === 'feedback' ? 0 : 1), total) + ' / ' + total, view.w / 2, 36);
  }

  function drawCountdown(n) {
    ctx.fillStyle = '#8a929d';
    ctx.font = '600 64px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), view.w / 2, view.h * 0.22);
  }

  function updateDebug(dt) {
    var d = run.dbg, s = run.session;
    d.fpsFrames++;
    d.fpsTime += dt;
    if (d.fpsTime >= 0.5) { d.fps = d.fpsFrames / d.fpsTime; d.fpsFrames = 0; d.fpsTime = 0; }
    var head = 'fps:    ' + d.fps.toFixed(0) + '\n' + 'break:  ' + breakTimer.active().toFixed(0) + 's\n';
    if (run.kind === 'mot') {
      var chk = s.field.check();
      $('debug').textContent = head +
        'phase:  ' + s.phase + '  t ' + s.t.toFixed(1) + '\n' +
        'level:  ' + s.difficulty.level() + '  speed ' + s.field.speed + '  targets ' + (s.current ? s.current.targets.length : '-') + '\n' +
        'minGap: ' + chk.minEdge.toFixed(1) + 'px  inside ' + chk.inside;
      return;
    }
    var sum = s.summary();
    $('debug').textContent = head +
      'path:   ' + s.mover.path + '\n' +
      'clock:  ' + s.clock.toFixed(1) + ' / ' + s.opts.duration + 's\n' +
      'level:  ' + s.difficulty.level() + '  speed ' + s.mover.speed.toFixed(0) + '  show ' + Math.round(s.showTime * 1000) + 'ms\n' +
      'gap:    ' + (s.visibleGap() || '-') + (s.tracker.pending() ? ' (waiting)' : '') + '\n' +
      'c/w/m:  ' + sum.correct + '/' + sum.wrong + '/' + sum.missed + '  false: ' + sum.falsePresses;
  }

  // ---------- الإعدادات (الشاشة) ----------
  function showSettings() {
    var st = settings();
    buildOptions('size-options', [
      { value: 'small', label: 'صغير' }, { value: 'medium', label: 'متوسط' }, { value: 'large', label: 'كبير' }
    ], function (v) { return v === st.size; }, function (v) { store.setSettings({ size: v }); });
    var range = $('max-speed');
    range.min = cfg.settings.maxSpeedMin;
    range.max = cfg.settings.maxSpeedMax;
    range.step = cfg.settings.maxSpeedStep;
    range.value = st.maxSpeed;
    $('max-speed-value').textContent = st.maxSpeed + ' بكسل/ث';
    showScreen('settings');
  }

  $('manual-speed').addEventListener('input', function () {
    var v = parseInt(this.value, 10);
    $('manual-speed-value').textContent = v + ' بكسل/ث';
    store.setSettings({ manualSpeed: v });
  });

  $('max-speed').addEventListener('input', function () {
    var v = parseInt(this.value, 10);
    $('max-speed-value').textContent = v + ' بكسل/ث';
    store.setSettings({ maxSpeed: v });
  });

  // ---------- الإدخال ----------
  var KEY_DIR = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

  function onStart() {
    if (state.mode === 'relief') { startRelief(); return; }
    if (!store.seenHelp(state.mode)) showHelp();
    else startTraining(false);
  }

  $('btn-start').addEventListener('click', onStart);
  $('btn-help').addEventListener('click', function () {
    if (state.mode === 'relief') { state.mode = 'pursuit'; buildHome(); }
    showHelp();
  });
  $('btn-settings').addEventListener('click', showSettings);
  $('btn-practice').addEventListener('click', function () { startTraining(true); });
  $('btn-help-start').addEventListener('click', function () { store.markHelpSeen(state.mode); startTraining(false); });
  var backs = document.querySelectorAll('[data-back]');
  for (var i = 0; i < backs.length; i++) backs[i].addEventListener('click', function () { showHome(); });

  document.addEventListener('keydown', function (e) {
    if (state.screen !== 'train' || !run) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) setPaused(!loop.paused, 'user');
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      exitTraining();
      return;
    }
    if (run.kind === 'relief') {
      if (e.key === 'Enter' && !e.repeat && !loop.paused) { e.preventDefault(); run.session.skip(); }
      return;
    }
    var dir = KEY_DIR[e.key];
    if (!dir || run.kind !== 'pursuit') return;
    e.preventDefault();
    if (e.repeat || loop.paused || run.countdown > 0) return;
    // زمن الضغط الفعلي بين إطارين، على ساعة الجلسة
    var extra = loop.last ? Math.max(0, Math.min((e.timeStamp - loop.last) / 1000, cfg.loop.maxFrameDt)) : 0;
    run.session.press(dir, run.session.clock + extra);
  });

  // الماوس للإجابة فقط في نمط عدة أهداف
  canvas.addEventListener('mousedown', function (e) {
    if (!run || run.kind !== 'mot' || loop.paused) return;
    var rect = canvas.getBoundingClientRect();
    var s = run.session;
    s.select(s.field.hit(e.clientX - rect.left, e.clientY - rect.top));
  });

  window.addEventListener('resize', function () {
    if (state.screen === 'train') resizeCanvas();
  });

  // إيقاف مؤقت تلقائي عند الخروج من النافذة
  window.addEventListener('blur', function () {
    if (state.screen === 'train' && run && !loop.paused) setPaused(true, 'auto');
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state.screen === 'train' && run && !loop.paused) setPaused(true, 'auto');
  });

  buildHome();

  // للاختبار من الكونسول
  ET.app = {
    state: state, loop: loop, store: store, breakTimer: breakTimer,
    getRun: function () { return run; },
    setPaused: setPaused
  };
})();
