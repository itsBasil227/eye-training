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

  var MODE_NAMES = { pursuit: 'المتابعة', mot: 'تتبع عدة أهداف' };

  var HELP = {
    pursuit: [
      'دائرة تتحرك على الشاشة، وبداخلها حلقة صغيرة. ثبّت نظرك عليها وتابعها بعينك.',
      'لما تنفتح الحلقة للحظة، اضغط السهم باتجاه الفتحة (⁦↑ ↓ ← →⁩).'
    ],
    mot: [
      'تتميز بعض الدوائر لثانيتين، ثم تتشابه كلها وتتحرك ' + mc.moveTime + ' ثوانٍ. تابع المميزة بعينك.',
      'لما تتوقف، اضغط بالماوس على الدوائر الأصلية. الجلسة ' + mc.rounds + ' جولات.'
    ]
  };

  function buildHome() {
    buildOptions('mode-options', [
      { value: 'pursuit', label: MODE_NAMES.pursuit },
      { value: 'mot', label: MODE_NAMES.mot }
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
    $('how').textContent = HELP[state.mode][0];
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
    else run.session.mover.setArea(view.w, view.h, run.radius + pc.edgePadding);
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
    loop.start(frame);
    $('debug').classList.toggle('hidden', !DEBUG);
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
    else showScreen('home');
  }

  function finishTraining() {
    var r = stopTraining();
    if (r.practice) {
      showHelp('انتهت التجربة ولم تُحسب. ابدأ التمرين لما تكون جاهز.');
      return;
    }
    var sum = r.session.summary();
    var prev = store.lastComparable(r.kind, r.kind === 'pursuit' ? r.duration : null);
    var rec = { mode: r.kind, date: new Date().toISOString(), manualSpeed: r.fixedSpeed || null };
    if (r.kind === 'pursuit') { rec.duration = r.duration; rec.path = r.session.mover.path; }
    for (var k in sum) rec[k] = sum[k];
    var saved = store.addSession(rec);
    store.setLevel(r.kind, sum.endLevel);
    showResult(rec, prev, saved);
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
      ? 'صار لك ' + Math.round(cfg.safety.breakAfter / 60) + ' دقائق تتمرن. أرح عينك: انظر لشيء بعيد ورمّش. اضغط Space لما تكون جاهز، أو Esc للخروج.'
      : 'اضغط Space للمتابعة، أو Esc للخروج.';
  }

  function frame(dt) {
    // التحقق من الحجم كل إطار (احتياط إذا لم يصل حدث resize)
    if (canvas.clientWidth !== view.w || canvas.clientHeight !== view.h ||
        (window.devicePixelRatio || 1) !== view.dpr) {
      resizeCanvas();
    }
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
    else if (s.phase === 'feedback') msg = cur.correct + ' من ' + cur.targets.length;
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

  // ---------- نتيجة الجلسة ----------
  function fmtPct(x) { return x == null ? '—' : Math.round(x * 100) + '%'; }
  function fmtMs(x) { return x == null ? '—' : Math.round(x * 1000) + ' ms'; }
  function ratio(a, b) { return b ? a / b : null; }
  var CMP_TEXT = { better: 'أفضل', worse: 'أقل', same: 'نفسها' };

  // [label, value text, prev text, comparison]
  function resultRows(cur, prev) {
    var cmp = ET.stats.compare;
    var P = prev || {};
    if (cur.mode === 'mot') {
      return [
        ['الاختيارات الصحيحة', cur.correct + ' من ' + cur.possible, prev ? P.correct + ' من ' + P.possible : '—',
          cmp(ratio(cur.correct, cur.possible), prev ? ratio(P.correct, P.possible) : null, true)],
        ['الجولات الكاملة', cur.perfectRounds + ' من ' + cur.rounds + ' (' + fmtPct(cur.perfectRate) + ')',
          prev ? fmtPct(P.perfectRate) : '—', cmp(cur.perfectRate, P.perfectRate, true)],
        ['المستوى (البداية ← النهاية)', cur.startLevel + ' ← ' + cur.endLevel, prev ? String(P.endLevel) : '—', null],
        ['أعلى مستوى في الجلسة', cur.highestLevel, prev ? P.highestLevel : '—', cmp(cur.highestLevel, P.highestLevel, true)]
      ];
    }
    return [
      ['نسبة الإجابات الصحيحة', fmtPct(cur.accuracy), prev ? fmtPct(P.accuracy) : '—', cmp(cur.accuracy, P.accuracy, true)],
      ['وسيط زمن الاستجابة (للصحيحة)', fmtMs(cur.medianRt), prev ? fmtMs(P.medianRt) : '—', cmp(cur.medianRt, P.medianRt, false)],
      ['صحيحة', cur.correct, prev ? P.correct : '—', null],
      ['خاطئة', cur.wrong, prev ? P.wrong : '—', null],
      ['فائتة', cur.missed, prev ? P.missed : '—', cmp(cur.missed, P.missed, false)],
      ['ضغطات بدون رمز', cur.falsePresses, prev ? P.falsePresses : '—', cmp(cur.falsePresses, P.falsePresses, false)],
      ['عدد الرموز', cur.total, prev ? P.total : '—', null],
      ['المستوى (البداية ← النهاية)', cur.startLevel + ' ← ' + cur.endLevel, prev ? String(P.endLevel) : '—', null],
      ['أعلى مستوى في الجلسة', cur.highestLevel, prev ? P.highestLevel : '—', cmp(cur.highestLevel, P.highestLevel, true)]
    ];
  }

  function cell(tag, text, cls) {
    var el = document.createElement(tag);
    el.textContent = text == null ? '—' : String(text);
    if (cls) el.className = cls;
    return el;
  }

  function showResult(cur, prev, saved) {
    var tbody = $('result-rows');
    tbody.innerHTML = '';
    resultRows(cur, prev).forEach(function (r) {
      var tr = document.createElement('tr');
      tr.appendChild(cell('td', r[0]));
      tr.appendChild(cell('td', r[1], 'num'));
      var p = cell('td', r[2], 'num prev');
      if (r[3]) {
        var tag = document.createElement('span');
        tag.className = 'cmp ' + r[3];
        tag.textContent = CMP_TEXT[r[3]];
        p.appendChild(tag);
      }
      tr.appendChild(p);
      tbody.appendChild(tr);
    });
    var label = cur.mode === 'pursuit'
      ? MODE_NAMES.pursuit + ' · ' + formatDuration(cur.duration)
      : MODE_NAMES.mot;
    if (cur.manualSpeed) label += ' · سرعة يدوية ' + cur.manualSpeed + ' بكسل/ث';
    $('result-mode').textContent = label;
    $('result-prev-note').textContent = prev
      ? 'المقارنة بآخر جلسة بنفس النمط والمدة (' + formatDate(prev.date) + ').'
      : 'لا توجد جلسة سابقة بنفس النمط والمدة للمقارنة.';
    $('result-save-warning').classList.toggle('hidden', saved);
    ET.app.lastSummary = cur;
    showScreen('result');
  }

  function formatDuration(sec) {
    if (sec < 60) return sec + ' ثانية';
    var m = Math.round(sec / 60);
    return m + (m === 1 ? ' دقيقة' : ' دقائق');
  }

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleString('ar-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return iso; }
  }

  // ---------- السجل ----------
  var chartState = {}; // mode -> {points, ...} للتلميح

  function showHistory() {
    ['pursuit', 'mot'].forEach(function (mode) {
      var list = store.sessions(mode);
      var hi = store.highestLevel(mode);
      $('hist-' + mode + '-meta').textContent = list.length
        ? 'عدد الجلسات: ' + list.length + ' · أعلى مستوى وصلت له: ' + hi
        : 'لا توجد جلسات بعد.';
      $('hist-' + mode + '-body').classList.toggle('hidden', !list.length);
      if (list.length) {
        fillHistoryTable(mode, list);
      }
    });
    $('history-storage-warning').classList.toggle('hidden', store.available());
    showScreen('history');
    // الرسم بعد ظهور الشاشة ليُعرف عرض الحاوية
    ['pursuit', 'mot'].forEach(function (mode) {
      var list = store.sessions(mode);
      if (list.length) drawHistoryChart(mode, list);
    });
  }

  function metricOf(s) { return s.mode === 'mot' ? s.perfectRate : s.accuracy; }

  function fillHistoryTable(mode, list) {
    var tbody = $('hist-' + mode + '-rows');
    tbody.innerHTML = '';
    list.slice(-5).reverse().forEach(function (s) {
      var tr = document.createElement('tr');
      tr.appendChild(cell('td', formatDate(s.date)));
      if (mode === 'pursuit') tr.appendChild(cell('td', formatDuration(s.duration)));
      tr.appendChild(cell('td', fmtPct(metricOf(s)), 'num'));
      tr.appendChild(cell('td', s.endLevel, 'num'));
      tbody.appendChild(tr);
    });
  }

  function drawHistoryChart(mode, list) {
    var cv = $('hist-' + mode + '-chart');
    var pts = list.slice(-30);
    var w = cv.clientWidth || 440, h = 170, dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.height = h + 'px';
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    var padL = 12, padR = 44, padT = 10, padB = 22;
    var x0 = padL, x1 = w - padR, y0 = padT, y1 = h - padB;
    // من اليمين لليسار: الأقدم يمين والأحدث يسار
    function X(i) { return pts.length === 1 ? (x0 + x1) / 2 : x1 - (x1 - x0) * i / (pts.length - 1); }
    function Y(v) { return y1 - (y1 - y0) * v; }

    // شبكة خفيفة 0/50/100%
    g.font = '11px "Segoe UI", Tahoma, sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    [0, 0.5, 1].forEach(function (v) {
      g.strokeStyle = '#262c35';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x0, Y(v) + 0.5); g.lineTo(x1, Y(v) + 0.5); g.stroke();
      g.fillStyle = '#6b737e';
      g.fillText(Math.round(v * 100) + '%', x1 + 6, Y(v));
    });
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText('الجلسات (الأقدم ← الأحدث)', (x0 + x1) / 2, y1 + 6);

    // الخط
    var color = '#7fa7c9';
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.lineJoin = 'round';
    g.beginPath();
    var started = false;
    pts.forEach(function (s, i) {
      var v = metricOf(s);
      if (v == null) { started = false; return; }
      if (!started) { g.moveTo(X(i), Y(v)); started = true; } else g.lineTo(X(i), Y(v));
    });
    g.stroke();
    pts.forEach(function (s, i) {
      var v = metricOf(s);
      if (v == null) return;
      g.beginPath();
      g.arc(X(i), Y(v), 4, 0, Math.PI * 2);
      g.fillStyle = color; g.fill();
      g.lineWidth = 2; g.strokeStyle = '#1b1f26'; g.stroke();
    });

    chartState[mode] = { pts: pts, X: X, Y: Y };
  }

  function setupChartHover(mode) {
    var cv = $('hist-' + mode + '-chart'), tip = $('hist-' + mode + '-tip');
    cv.addEventListener('mousemove', function (e) {
      var st = chartState[mode];
      if (!st || !st.pts.length) return;
      var rect = cv.getBoundingClientRect(), mx = e.clientX - rect.left;
      var best = 0, bd = Infinity;
      st.pts.forEach(function (s, i) { var d = Math.abs(st.X(i) - mx); if (d < bd) { bd = d; best = i; } });
      var s = st.pts[best];
      tip.textContent = formatDate(s.date) + ' · ' + fmtPct(metricOf(s)) + ' · مستوى ' + s.endLevel;
      tip.style.left = Math.min(Math.max(st.X(best) - 80, 0), rect.width - 160) + 'px';
      tip.classList.remove('hidden');
    });
    cv.addEventListener('mouseleave', function () { tip.classList.add('hidden'); });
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
    if (!store.seenHelp(state.mode)) showHelp();
    else startTraining(false);
  }

  $('btn-start').addEventListener('click', onStart);
  $('btn-help').addEventListener('click', function () { showHelp(); });
  $('btn-history').addEventListener('click', showHistory);
  $('btn-settings').addEventListener('click', showSettings);
  $('btn-practice').addEventListener('click', function () { startTraining(true); });
  $('btn-help-start').addEventListener('click', function () { store.markHelpSeen(state.mode); startTraining(false); });
  $('btn-again').addEventListener('click', function () { startTraining(false); });
  $('btn-clear').addEventListener('click', function () {
    if (window.confirm('مسح كل النتائج والمستويات المحفوظة؟ لا يمكن التراجع.')) {
      store.clearResults();
      showHistory();
    }
  });
  var backs = document.querySelectorAll('[data-back]');
  for (var i = 0; i < backs.length; i++) backs[i].addEventListener('click', function () { buildSpeedControl(); showScreen('home'); });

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
    if (state.screen === 'history') showHistory();
  });

  // إيقاف مؤقت تلقائي عند الخروج من النافذة
  window.addEventListener('blur', function () {
    if (state.screen === 'train' && run && !loop.paused) setPaused(true, 'auto');
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state.screen === 'train' && run && !loop.paused) setPaused(true, 'auto');
  });

  setupChartHover('pursuit');
  setupChartHover('mot');
  buildHome();

  // للاختبار من الكونسول
  ET.app = {
    state: state, loop: loop, store: store, breakTimer: breakTimer,
    getRun: function () { return run; },
    setPaused: setPaused
  };
})();
