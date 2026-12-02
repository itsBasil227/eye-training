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

  // جهاز لمسي بدون كيبورد (جوال/تابلت): تظهر أزرار على الشاشة
  function isTouch() {
    return !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  }
  var TOUCH_RESERVE = 150; // مساحة أزرار اللمس أسفل الشاشة (px)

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
      sound: s.sound !== false,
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

  // أسهم الكيبورد كأزرار منفصلة تُقرأ بترتيب النص العربي (من اليمين): ↑ ↓ ← →
  var ARROW_KEYS = '<span class="keys"><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd></span>';

  // نصوص ثابتة من البرنامج نفسه (HTML موثوق)
  var HELP = {
    pursuit: [
      'دائرة تتحرك على الشاشة، وبداخلها حلقة صغيرة. ثبّت نظرك عليها وتابعها بعينك.',
      'لما تنفتح الحلقة للحظة، اضغط السهم باتجاه الفتحة: ' + ARROW_KEYS
    ],
    mot: [
      'تتميز بعض الدوائر لثانيتين، ثم تتشابه كلها وتتحرك ' + mc.moveTime + ' ثوانٍ. تابع المميزة بعينك فقط.',
      'لما تتوقف، يطلع رقم على كل دائرة. اضغط أرقام الدوائر الأصلية من الكيبورد (<kbd>1</kbd> إلى <kbd>' + mc.balls + '</kbd>)، والضغط مرة ثانية يلغي الاختيار. الجلسة ' + mc.rounds + ' جولات.'
    ]
  };

  function reliefMinutes() {
    return Math.round(new ET.relief.ReliefSession(cfg.relief.steps, cfg.relief.introTime).totalTime() / 60);
  }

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

    // وصف إراحة العين: ملخص + قائمة التمارين
    $('relief-summary').textContent = cfg.relief.steps.length + ' تمارين قصيرة · حوالي ' + reliefMinutes() + ' دقائق';
    var ul = $('relief-list');
    ul.innerHTML = '';
    cfg.relief.steps.forEach(function (st) {
      var li = document.createElement('li');
      li.textContent = st.title;
      ul.appendChild(li);
    });

    var roundSec = mc.highlightTime + mc.moveTime + mc.feedbackTime;
    $('mot-info').textContent = 'الجلسة ' + mc.rounds + ' جولات ثابتة، فما فيه اختيار مدة. كل جولة حوالي ' +
      Math.round(roundSec + 3) + ' ثانية مع الاختيار.';

    buildSpeedControl();
    updateModeFields();
    $('storage-warning').classList.toggle('hidden', store.available());
  }

  function setRangeLabels(minId, maxId, min, max) {
    $(minId).textContent = 'أبطأ ' + min;
    $(maxId).textContent = max + ' أسرع';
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
    setRangeLabels('manual-speed-min', 'manual-speed-max', cfg.settings.manualSpeedMin, st.maxSpeed);
    $('manual-speed-value').textContent = st.manualSpeed + ' بكسل/ث';
    $('speed-manual').classList.toggle('hidden', st.speedMode !== 'manual');
  }

  function updateModeFields() {
    var m = state.mode;
    $('field-path').classList.toggle('hidden', m !== 'pursuit');
    $('field-duration').classList.toggle('hidden', m !== 'pursuit');
    $('mot-info').classList.toggle('hidden', m !== 'mot');
    $('field-speed').classList.toggle('hidden', m === 'relief');
    $('relief-info').classList.toggle('hidden', m !== 'relief');
    $('how').classList.toggle('hidden', m === 'relief');
    if (m !== 'relief') $('how').textContent = m === 'pursuit' ? HELP.pursuit[0] : HELP.mot[0];
  }

  function showHome(msg) {
    buildSpeedControl();
    $('home-msg').textContent = msg || '';
    $('home-msg').classList.toggle('hidden', !msg);
    showScreen('home');
  }

  function showHelp(msg) {
    $('help-title').textContent = 'طريقة ' + MODE_NAMES[state.mode];
    $('help-line1').innerHTML = HELP[state.mode][0];
    $('help-line2').innerHTML = HELP[state.mode][1];
    $('help-msg').textContent = msg || '';
    $('help-msg').classList.toggle('hidden', !msg);
    $('help-dont-show').checked = true;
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

  // ---------- الصوت ----------
  var audioCtx = null;
  function beep(freq, dur, vol) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { /* بدون صوت إذا لم يكن متاحًا */ }
  }

  // صوت هادئ (للتمارين اللي تكون فيها العين بعيدة عن الشاشة)
  function playTone() { beep(528, 0.9, cfg.relief.toneVolume); }

  // ردة فعل خفيفة للإجابة (اختيارية من الإعدادات)
  function feedbackSound(kind) {
    if (!run || !run.sound) return;
    var f = cfg.feedback;
    if (kind === 'correct') beep(f.correctFreq, f.soundTime, f.volume);
    else if (kind === 'wrong' || kind === 'missed') beep(f.wrongFreq, f.soundTime, f.volume);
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
    else if (run.kind === 'pursuit') {
      // الهدف يكبر على الشاشات الكبيرة ليبقى الرمز واضحًا
      var k = Math.min(Math.max(Math.min(view.w, view.h) / pc.scaleRefSize, 1), pc.scaleMax);
      run.radius = Math.round(run.baseRadius * k);
      // على اللمس: الهدف يتحرك فوق أزرار الأسهم
      var h = run.touch ? Math.max(120, view.h - TOUCH_RESERVE) : view.h;
      run.session.mover.setArea(view.w, h, run.radius + pc.edgePadding);
    }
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
        topInset: mc.topInset, bottomInset: isTouch() ? TOUCH_RESERVE - 40 : mc.bottomInset,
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
      touch: isTouch(),
      baseRadius: st.targetRadius,
      radius: st.targetRadius,
      sound: st.sound,
      duration: state.duration,
      fixedSpeed: fixedSpeed,
      session: session,
      countdown: pc.countdown,
      fb: null,          // ردة الفعل الحالية {kind, t}
      motFeedbackRound: -1,
      pausedAt: 0,
      dbg: { fpsFrames: 0, fpsTime: 0, fps: 0 }
    };
    $('practice-badge').classList.toggle('hidden', !practice);
    resizeCanvas();
    setPaused(false);
    setTrainUi(kind);
    updateHud();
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
    $('hud').classList.toggle('hidden', kind !== 'pursuit');
    $('train-hint').innerHTML = relief
      ? '<kbd>Space</kbd> إيقاف مؤقت · <kbd>Enter</kbd> التالي · <kbd>Esc</kbd> خروج'
      : kind === 'mot'
        ? '<kbd>Space</kbd> إيقاف مؤقت · <kbd>Esc</kbd> خروج · الأرقام للاختيار'
        : '<kbd>Space</kbd> إيقاف مؤقت · <kbd>Esc</kbd> خروج';
    var tc = $('touch-controls');
    tc.setAttribute('data-kind', kind);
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
    var top = Math.min(230, view.h * 0.4), bottom = view.h - 60;
    var cx = view.w / 2, cy = (top + bottom) / 2;
    var ax = Math.max(0, Math.min(view.w / 2 - 60, view.w * 0.33)), ay = Math.max(0, (bottom - top) / 2 - 30);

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
    store.setLevel(r.kind, r.session.difficulty.level());
    showResult(r);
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
    if (reason === 'reminder') {
      $('pause-title').textContent = 'قاعدة 20-20-20';
      $('pause-text').textContent = 'مرت 20 دقيقة. انظر لشيء بعيد (6 أمتار أو أكثر) لمدة 20 ثانية ورمّش ببطء. اضغط Space لما تكون جاهز.';
      return;
    }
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
      var lastBefore = run.kind === 'pursuit' ? s.tracker.last() : null;
      s.update(dt);
      if (s.done) { finishTraining(); return; }
      if (run.kind === 'pursuit') {
        var lastAfter = s.tracker.last();
        if (lastAfter && lastAfter !== lastBefore && lastAfter.outcome === 'missed') showFeedback('missed');
      } else if (s.phase === 'feedback' && run.motFeedbackRound !== s.rounds.length) {
        run.motFeedbackRound = s.rounds.length;
        var last = s.rounds[s.rounds.length - 1];
        feedbackSound(last.perfect ? 'correct' : 'wrong');
      }
      if (breakTimer.addActive(dt)) setPaused(true, 'break');
    }
    if (run.fb) run.fb.t += dt;
    if (run.kind === 'mot') {
      canvas.classList.toggle('picking', s.phase === 'select');
      drawMot(s);
    } else {
      draw(s.mover.position(), s.visibleGap());
      updateHud();
    }
    if (run.countdown > 0) drawCountdown(Math.ceil(run.countdown));
    if (DEBUG) updateDebug(dt);
  }

  function showFeedback(kind) {
    if (!run) return;
    run.fb = { kind: kind, t: 0 };
    feedbackSound(kind);
    updateHud();
  }

  // عدّاد أثناء المتابعة
  function updateHud() {
    if (!run || run.kind !== 'pursuit') return;
    var sum = run.session.summary();
    var left = Math.max(0, Math.ceil(run.session.opts.duration - run.session.clock));
    $('hud-correct').textContent = sum.correct;
    $('hud-wrong').textContent = sum.wrong;
    $('hud-missed').textContent = sum.missed;
    $('hud-time').textContent = Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2);
  }

  var GAP_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
  var FB_COLORS = { correct: 'correct', wrong: 'wrong', missed: 'missed', none: 'ring' };

  function draw(pos, gapDir) {
    var r = run.radius, c = cfg.colors;
    ctx.fillStyle = c.background;
    ctx.fillRect(0, 0, view.w, view.h);

    // ردة فعل: حلقة ملونة حول الهدف تتلاشى بهدوء (بدون وميض)
    var fb = run.fb;
    if (fb && fb.t < cfg.feedback.showTime) {
      var a = 1 - fb.t / cfg.feedback.showTime;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r + 8, 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = c[FB_COLORS[fb.kind]] || c.ring;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fillStyle = c.target;
    ctx.fill();

    // حلقة Landolt C: فتحة أوسع من سُمك الخط وتباين عالٍ
    var R = r * pc.ring.radius;
    var w = Math.max(2.5, r * pc.ring.width);
    ctx.lineWidth = w;
    ctx.strokeStyle = c.ring;
    ctx.beginPath();
    if (gapDir) {
      var ang = GAP_ANGLE[gapDir];
      var half = Math.asin(Math.min(1, (w * pc.ring.gap) / 2 / R));
      ctx.arc(pos.x, pos.y, R, ang + half, ang - half + Math.PI * 2);
    } else {
      ctx.arc(pos.x, pos.y, R, 0, Math.PI * 2);
    }
    ctx.stroke();
  }

  function drawMot(s) {
    var c = cfg.colors, f = s.field, r = f.r, cur = s.current;
    ctx.fillStyle = c.background;
    ctx.fillRect(0, 0, view.w, view.h);
    var labels = s.selectLabels();
    var numOf = {};
    if (labels) labels.forEach(function (bi, n) { numOf[bi] = n + 1; });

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
      // رقم الاختيار (يظهر فقط بعد توقف الحركة)
      if (numOf[i] && s.phase === 'select' && !run.touch) {
        ctx.fillStyle = '#14171c';
        ctx.font = '700 ' + Math.round(r * 0.95) + 'px "Segoe UI", Tahoma, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.direction = 'ltr';
        ctx.fillText(String(numOf[i]), b.x, b.y + 1);
      }
    }
    var msg = '';
    if (s.phase === 'highlight') msg = 'تابع الدوائر المميزة بعينك';
    else if (s.phase === 'move') msg = 'تابعها بعينك';
    else if (s.phase === 'select') msg = (run.touch ? 'المس الدوائر الأصلية' : 'اضغط أرقام الدوائر الأصلية') + ' (' + cur.selected.length + ' من ' + cur.targets.length + ')';
    else if (s.phase === 'feedback') msg = cur.correct + ' من ' + cur.targets.length + ' صحيحة';
    ctx.fillStyle = '#d5dbe3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.direction = 'rtl';
    // النص يصغر ليناسب عرض الشاشات الصغيرة
    var fs = 20;
    ctx.font = '600 ' + fs + 'px "Segoe UI", Tahoma, sans-serif';
    while (fs > 13 && ctx.measureText(msg).width > view.w - 24) {
      fs--;
      ctx.font = '600 ' + fs + 'px "Segoe UI", Tahoma, sans-serif';
    }
    ctx.fillText(msg, view.w / 2, 14);
    ctx.fillStyle = '#9aa4b1';
    ctx.font = '16px "Segoe UI", Tahoma, sans-serif';
    var total = s.o.rounds;
    ctx.fillText('جولة ' + Math.min(s.rounds.length + (s.phase === 'feedback' ? 0 : 1), total) + ' من ' + total, view.w / 2, 42);
  }

  function drawCountdown(n) {
    ctx.fillStyle = '#aab3be';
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
      'path:   ' + s.mover.path + '  r ' + run.radius + '\n' +
      'clock:  ' + s.clock.toFixed(1) + ' / ' + s.opts.duration + 's\n' +
      'level:  ' + s.difficulty.level() + '  speed ' + s.mover.speed.toFixed(0) + '  show ' + Math.round(s.showTime * 1000) + 'ms\n' +
      'gap:    ' + (s.visibleGap() || '-') + (s.tracker.pending() ? ' (waiting)' : '') + '\n' +
      'c/w/m:  ' + sum.correct + '/' + sum.wrong + '/' + sum.missed + '  false: ' + sum.falsePresses;
  }

  // ---------- نتيجة الجلسة ----------
  // عزل النسبة حتى لا تنقلب علامة % داخل النص العربي
  function fmtPct(x) { return x == null ? '—' : '⁦' + Math.round(x * 100) + '%⁩'; }
  function fmtMs(x) { return x == null ? '—' : Math.round(x * 1000) + ' مللي ثانية'; }

  function showResult(r) {
    var sum = r.session.summary();
    var rows;
    if (r.kind === 'mot') {
      rows = [
        ['الاختيارات الصحيحة', sum.correct + ' من ' + sum.possible],
        ['الجولات الكاملة', sum.perfectRounds + ' من ' + sum.rounds + ' (' + fmtPct(sum.perfectRate) + ')'],
        ['المستوى (البداية ← النهاية)', sum.startLevel + ' ← ' + sum.endLevel],
        ['أعلى مستوى في الجلسة', sum.highestLevel]
      ];
      $('result-headline').textContent = fmtPct(sum.possible ? sum.correct / sum.possible : null);
      $('result-headline-label').textContent = 'اختيارات صحيحة';
    } else {
      rows = [
        ['صحيحة', sum.correct],
        ['خاطئة', sum.wrong],
        ['فائتة', sum.missed],
        ['ضغطات بدون رمز', sum.falsePresses],
        ['وسيط زمن الاستجابة', fmtMs(sum.medianRt)],
        ['المستوى (البداية ← النهاية)', sum.startLevel + ' ← ' + sum.endLevel],
        ['أعلى مستوى في الجلسة', sum.highestLevel]
      ];
      $('result-headline').textContent = fmtPct(sum.accuracy);
      $('result-headline-label').textContent = 'إجابات صحيحة';
    }
    $('result-mode').textContent = MODE_NAMES[r.kind] +
      (r.kind === 'pursuit' ? ' · ' + Math.round(r.duration / 60 * 10) / 10 + ' د' : '') +
      (r.fixedSpeed ? ' · سرعة يدوية ' + r.fixedSpeed : '');
    var tbody = $('result-rows');
    tbody.innerHTML = '';
    rows.forEach(function (row) {
      var tr = document.createElement('tr');
      var a = document.createElement('td'); a.textContent = row[0];
      var b = document.createElement('td'); b.textContent = row[1]; b.className = 'num';
      tr.appendChild(a); tr.appendChild(b);
      tbody.appendChild(tr);
    });
    ET.app.lastSummary = sum;
    showScreen('result');
  }

  // ---------- الإعدادات (الشاشة) ----------
  function showSettings() {
    var st = settings();
    buildOptions('size-options', [
      { value: 'small', label: 'صغير' }, { value: 'medium', label: 'متوسط' }, { value: 'large', label: 'كبير' }
    ], function (v) { return v === st.size; }, function (v) { store.setSettings({ size: v }); });
    buildOptions('reminder-options', [
      { value: true, label: 'مفعّل' }, { value: false, label: 'مطفأ' }
    ], function (v) { return v === (store.getSettings().reminder === true); }, function (v) {
      store.setSettings({ reminder: v });
      reminderTimer.rest(Infinity);
    });
    buildOptions('sound-options', [
      { value: true, label: 'مفعّل' }, { value: false, label: 'مطفأ' }
    ], function (v) { return v === st.sound; }, function (v) { store.setSettings({ sound: v }); });
    var range = $('max-speed');
    range.min = cfg.settings.maxSpeedMin;
    range.max = cfg.settings.maxSpeedMax;
    range.step = cfg.settings.maxSpeedStep;
    range.value = st.maxSpeed;
    setRangeLabels('max-speed-min', 'max-speed-max', cfg.settings.maxSpeedMin, cfg.settings.maxSpeedMax);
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
  $('btn-guide').addEventListener('click', function () { $('screen-guide').scrollTop = 0; showScreen('guide'); });

  // ---------- تذكير 20-20-20 ----------
  // يعد الوقت والصفحة ظاهرة فقط، ويذكّر كل 20 دقيقة (اختياري من الإعدادات)
  var reminderTimer = ET.stats.createBreakTimer(cfg.reminder.every, Infinity);
  var reminderLeft = 0, reminderLast = performance.now();
  function reminderTick() {
    var now = performance.now(), dt = Math.min((now - reminderLast) / 1000, 5);
    reminderLast = now;
    if (store.getSettings().reminder !== true || document.hidden) return;
    if (reminderLeft > 0) {
      reminderLeft = Math.max(0, reminderLeft - dt);
      $('reminder-count').textContent = Math.ceil(reminderLeft);
      if (reminderLeft === 0) { playTone(); $('reminder-banner').classList.add('hidden'); }
      return;
    }
    // أثناء تمارين الإراحة أو التوقف ما نذكّر
    if (run && (run.kind === 'relief' || loop.paused)) return;
    if (reminderTimer.addActive(dt)) showReminder();
  }
  function showReminder() {
    playTone();
    if (run) { setPaused(true, 'reminder'); return; }
    reminderLeft = cfg.reminder.lookAway;
    $('reminder-count').textContent = reminderLeft;
    $('reminder-banner').classList.remove('hidden');
  }
  $('reminder-done').addEventListener('click', function () {
    reminderLeft = 0;
    $('reminder-banner').classList.add('hidden');
  });
  setInterval(reminderTick, 1000);
  $('btn-practice').addEventListener('click', function () { startTraining(true); });
  $('btn-help-start').addEventListener('click', function () {
    store.setHelpSeen(state.mode, $('help-dont-show').checked);
    startTraining(false);
  });
  $('btn-again').addEventListener('click', function () { startTraining(false); });
  var backs = document.querySelectorAll('[data-back]');
  for (var i = 0; i < backs.length; i++) backs[i].addEventListener('click', function () { showHome(); });

  function pressDir(dir, timeStamp) {
    if (!run || run.kind !== 'pursuit' || loop.paused || run.countdown > 0) return;
    // زمن الضغط الفعلي بين إطارين، على ساعة الجلسة
    var extra = loop.last && timeStamp ? Math.max(0, Math.min((timeStamp - loop.last) / 1000, cfg.loop.maxFrameDt)) : 0;
    var s = run.session;
    var r = s.press(dir, s.clock + extra);
    showFeedback(r ? r.outcome : 'none');
  }

  function pressNumber(n) {
    if (!run || run.kind !== 'mot' || loop.paused) return;
    run.session.selectNumber(n);
  }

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
    if (run.kind === 'mot') {
      var n = /^[1-9]$/.test(e.key) ? parseInt(e.key, 10) : 0;
      if (n && !e.repeat) { e.preventDefault(); pressNumber(n); }
      return;
    }
    var dir = KEY_DIR[e.key];
    if (!dir) return;
    e.preventDefault();
    if (e.repeat) return;
    pressDir(dir, e.timeStamp);
  });

  // لمس/ماوس على الدوائر (بديل اختياري للأرقام، مفيد على الجوال)
  canvas.addEventListener('pointerdown', function (e) {
    if (!run || run.kind !== 'mot' || loop.paused) return;
    var rect = canvas.getBoundingClientRect();
    var s = run.session;
    s.select(s.field.hit(e.clientX - rect.left, e.clientY - rect.top));
  });

  // أزرار اللمس (تظهر على الأجهزة اللمسية فقط)
  $('touch-controls').addEventListener('pointerdown', function (e) {
    var b = e.target.closest('button');
    if (!b || !run) return;
    e.preventDefault();
    var act = b.getAttribute('data-act');
    if (act === 'pause') setPaused(!loop.paused, 'user');
    else if (act === 'exit') exitTraining();
    else if (act === 'next' && run.kind === 'relief' && !loop.paused) run.session.skip();
    else if (act === 'dir') pressDir(b.getAttribute('data-dir'), 0);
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
    setPaused: setPaused,
    pressDir: pressDir,
    pressNumber: pressNumber,
    showReminder: function () { showReminder(); }
  };
})();
