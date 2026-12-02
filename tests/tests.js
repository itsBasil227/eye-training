/* اختبارات بسيطة بدون مكتبات. تعمل في المتصفح (tests/index.html) أو في Node (node tests/run.js). */
(function () {
  var ET = window.ET;
  var results = [];

  function test(name, fn) {
    try {
      fn();
      results.push({ name: name, ok: true });
    } catch (e) {
      results.push({ name: name, ok: false, error: e && e.message ? e.message : String(e) });
    }
  }
  function assert(cond, msg) {
    if (!cond) throw new Error(msg || 'assertion failed');
  }
  function near(a, b, eps, msg) {
    if (Math.abs(a - b) > eps) throw new Error((msg || 'not near') + ': ' + a + ' vs ' + b);
  }

  var M = ET.pursuit.Mover;
  var PATHS = ET.config.pursuit.paths;
  var MARGIN = 44;

  function runFor(path, seconds, hz, jitter) {
    var m = new M(path, 300);
    m.setArea(1280, 720, MARGIN);
    var t = 0, k = 0;
    var base = 1 / hz;
    while (t < seconds - 1e-9) {
      var dt = base;
      if (jitter) dt = base * (0.5 + ((k * 7919) % 100) / 100); // تذبذب ثابت قابل للتكرار
      if (t + dt > seconds) dt = seconds - t;
      m.step(dt);
      t += dt;
      k++;
    }
    return m.position();
  }

  // ---- المرحلة 1: الحركة ----
  PATHS.forEach(function (p) {
    test('[' + p + '] نفس الموقع بعد 3 ثوانٍ على 60Hz و144Hz و240Hz', function () {
      var a = runFor(p, 3, 60), b = runFor(p, 3, 144), c = runFor(p, 3, 240);
      near(a.x, b.x, 1e-6, 'x 60/144'); near(a.y, b.y, 1e-6, 'y 60/144');
      near(a.x, c.x, 1e-6, 'x 60/240'); near(a.y, c.y, 1e-6, 'y 60/240');
    });

    test('[' + p + '] نفس الموقع مع إطارات غير منتظمة', function () {
      var a = runFor(p, 3, 60), j = runFor(p, 3, 90, true);
      near(a.x, j.x, 1e-6, 'x'); near(a.y, j.y, 1e-6, 'y');
    });

    test('[' + p + '] متوسط السرعة يساوي السرعة المطلوبة', function () {
      var m = new M(p, 300);
      m.setArea(1280, 720, MARGIN);
      var prev = m.position(), dist = 0, dt = 1 / 144, T = 60;
      for (var i = 0; i < T / dt; i++) {
        m.step(dt);
        var q = m.position();
        dist += Math.hypot(q.x - prev.x, q.y - prev.y);
        prev = q;
      }
      near(dist / T, 300, 300 * 0.03, 'avg speed');
    });

    test('[' + p + '] يبقى داخل الشاشة، وبعد تغيير حجمها', function () {
      var sizes = [[1280, 720], [400, 300], [1920, 1080], [200, 900], [90, 90]];
      var m = new M(p, 500);
      for (var s = 0; s < sizes.length; s++) {
        var w = sizes[s][0], h = sizes[s][1];
        m.setArea(w, h, MARGIN);
        for (var i = 0; i < 3000; i++) {
          m.step(1 / 60);
          var q = m.position();
          var loX = Math.min(MARGIN, w / 2), hiX = Math.max(w - MARGIN, w / 2);
          var loY = Math.min(MARGIN, h / 2), hiY = Math.max(h - MARGIN, h / 2);
          assert(q.x >= loX - 1e-9 && q.x <= hiX + 1e-9, 'x out: ' + q.x + ' in ' + w + 'x' + h);
          assert(q.y >= loY - 1e-9 && q.y <= hiY + 1e-9, 'y out: ' + q.y + ' in ' + w + 'x' + h);
        }
      }
    });

    test('[' + p + '] الحركة ناعمة: لا قفزة أكبر من 3 أضعاف السرعة القصوى المتوقعة', function () {
      var m = new M(p, 300);
      m.setArea(1280, 720, MARGIN);
      var prev = m.position(), dt = 1 / 60, maxStep = 0;
      for (var i = 0; i < 6000; i++) {
        m.step(dt);
        var q = m.position();
        maxStep = Math.max(maxStep, Math.hypot(q.x - prev.x, q.y - prev.y));
        prev = q;
      }
      assert(maxStep < 300 * dt * 3, 'max step ' + maxStep.toFixed(2) + 'px');
    });
  });

  test('dt = 0 أو سالب لا يحرك الهدف', function () {
    var m = new M('circle', 300);
    m.setArea(800, 600, MARGIN);
    var a = m.position();
    m.step(0); m.step(-1);
    var b = m.position();
    assert(a.x === b.x && a.y === b.y);
  });

  // ---- المرحلة 2: الرموز والقياس ----
  var TO = 1.5;

  test('إجابة صحيحة داخل المهلة تُحسب صحيحة مع زمنها', function () {
    var t = ET.stats.createTracker(TO);
    t.show('left', 10);
    var r = t.press('left', 10.4);
    assert(r.outcome === 'correct'); near(r.rt, 0.4, 1e-9);
    assert(!t.pending());
  });

  test('اتجاه خاطئ يُحسب خطأ', function () {
    var t = ET.stats.createTracker(TO);
    t.show('up', 0);
    assert(t.press('down', 0.5).outcome === 'wrong');
  });

  test('بعد المهلة يُحسب فائتًا مرة واحدة فقط', function () {
    var t = ET.stats.createTracker(TO);
    t.show('up', 0);
    assert(t.update(1.0) === null);
    assert(t.update(1.6).outcome === 'missed');
    assert(t.update(2.0) === null);
    assert(t.trials().length === 1);
  });

  test('الضغط على الحد تمامًا (1.5 ثانية) ما زال مقبولًا', function () {
    var t = ET.stats.createTracker(TO);
    t.show('right', 2);
    assert(t.press('right', 3.5).outcome === 'correct');
  });

  test('الرمز لا يُحسب مرتين: ضغطة ثانية بعد الإجابة = ضغطة بدون رمز', function () {
    var t = ET.stats.createTracker(TO);
    t.show('up', 0);
    t.press('up', 0.3);
    assert(t.press('up', 0.5) === null);
    assert(t.trials().length === 1 && t.falsePresses() === 1);
  });

  test('ضغط بعد انتهاء المهلة (قبل التحديث): فائت + ضغطة بدون رمز', function () {
    var t = ET.stats.createTracker(TO);
    t.show('up', 0);
    assert(t.press('up', 2) === null);
    var tr = t.trials();
    assert(tr.length === 1 && tr[0].outcome === 'missed' && t.falsePresses() === 1);
  });

  test('ضغط بدون رمز يُسجل منفصلًا ولا يغير الرموز', function () {
    var t = ET.stats.createTracker(TO);
    t.press('left', 1); t.press('up', 2);
    assert(t.falsePresses() === 2 && t.trials().length === 0);
  });

  test('الملخص: النسبة ووسيط الزمن للصحيحة فقط', function () {
    var trials = [
      { outcome: 'correct', rt: 0.3 }, { outcome: 'correct', rt: 0.5 },
      { outcome: 'correct', rt: 0.9 }, { outcome: 'wrong', rt: 0.1 },
      { outcome: 'missed', rt: null }
    ];
    var s = ET.stats.summarize(trials, 4);
    assert(s.total === 5 && s.correct === 3 && s.wrong === 1 && s.missed === 1 && s.falsePresses === 4);
    near(s.accuracy, 0.6, 1e-9); near(s.medianRt, 0.5, 1e-9);
    near(ET.stats.median([0.4, 0.2, 0.8, 0.6]), 0.5, 1e-9);
  });

  test('ملخص فارغ لا يقسم على صفر', function () {
    var s = ET.stats.summarize([], 0);
    assert(s.accuracy === null && s.medianRt === null);
  });

  function seeded(seed) {
    return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  }
  function newSession(seed, duration) {
    var s = new ET.pursuit.PursuitSession({
      path: 'circle', speed: 200, duration: duration || 60,
      symbol: { intervalMin: 1.5, intervalMax: 4, showTime: 0.5, answerTimeout: 1.5 },
      rng: seeded(seed)
    });
    s.mover.setArea(1000, 700, 44);
    return s;
  }

  test('جلسة كاملة بإجابات عشوائية: كل رمز ظهر يُحسب مرة واحدة', function () {
    for (var seed = 1; seed <= 20; seed++) {
      var s = newSession(seed, 60), rng = seeded(seed + 1000), shown = 0, lastT0 = null;
      while (!s.done) {
        s.update(1 / 60);
        var cur = s.tracker.current();
        if (cur && cur.t0 !== lastT0) { shown++; lastT0 = cur.t0; }
        var x = rng();
        if (x < 0.03) s.press(ET.pursuit.DIRS[Math.floor(rng() * 4)]);
        else if (x < 0.05 && s.tracker.pending()) s.press(s.tracker.current().dir);
      }
      var sum = s.summary();
      assert(sum.total === shown, 'seed ' + seed + ': ' + sum.total + ' vs ' + shown);
      assert(sum.correct + sum.wrong + sum.missed === sum.total);
      assert(!s.tracker.pending());
    }
  });

  test('الفتحة تظهر 0.5 ثانية فقط، ثم تُغلق الحلقة مع بقاء المهلة', function () {
    var s = newSession(7, 60);
    while (!s.tracker.pending()) s.update(1 / 100);
    var t0 = s.clock;
    assert(s.visibleGap() !== null);
    while (s.clock < t0 + 0.6) s.update(1 / 100);
    assert(s.visibleGap() === null && s.tracker.pending());
  });

  test('الفترة بين الرموز بين 1.5 و4 ثوانٍ', function () {
    var s = newSession(3, 300), last = null, ok = true, n = 0;
    while (!s.done) {
      s.update(1 / 100);
      var cur = s.tracker.current();
      if (cur && cur.t0 !== last) {
        if (last !== null) {
          var gap = cur.t0 - (last + 1.5); // بدون إجابة: الرمز السابق يُحسم بعد 1.5
          if (gap < 1.5 - 0.02 || gap > 4 + 0.02) ok = false;
        }
        last = cur.t0; n++;
      }
    }
    assert(ok && n > 30, 'n=' + n);
  });

  test('لا يظهر رمز لا يكفي وقته للإجابة قبل نهاية الجلسة', function () {
    for (var seed = 1; seed <= 30; seed++) {
      var s = newSession(seed, 20);
      while (!s.done) s.update(1 / 60);
      s.tracker.trials().forEach(function (tr) { assert(tr.t0 + 1.5 <= 20 + 1e-9); });
    }
  });

  // ---- المرحلة 3: الصعوبة المتكيفة ----
  var D = ET.difficulty;
  var PC = ET.config.difficulty.pursuit;

  test('المتابعة: إجابتان صحيحتان متتاليتان ترفعان المستوى', function () {
    var d = new D.PursuitDifficulty(PC);
    d.record('correct'); assert(d.level() === 1, 'بعد واحدة');
    d.record('correct'); assert(d.level() === 2, 'بعد اثنتين');
    d.record('correct'); assert(d.level() === 2, 'العداد يبدأ من جديد');
    d.record('correct'); assert(d.level() === 3);
  });

  test('المتابعة: خطأ أو فائت ينزل المستوى ويصفر العداد', function () {
    var d = new D.PursuitDifficulty(PC, 5);
    d.record('wrong'); assert(d.level() === 4);
    d.record('missed'); assert(d.level() === 3);
    d.record('correct'); d.record('wrong'); d.record('correct');
    assert(d.level() === 2, 'الصحيحة قبل الخطأ لا تُحسب');
  });

  test('المتابعة: المستوى لا ينزل تحت 1 ولا يتجاوز 10', function () {
    var d = new D.PursuitDifficulty(PC);
    for (var i = 0; i < 20; i++) d.record('missed');
    assert(d.level() === 1);
    for (i = 0; i < 100; i++) d.record('correct');
    assert(d.level() === 10 && d.highest() === 10);
    var e = new D.PursuitDifficulty(PC, 99);
    assert(e.level() === 10, 'بداية خارج الحدود تُقص');
  });

  test('المتابعة: السرعة تزيد ومدة الظهور تقل من 500ms إلى 150ms', function () {
    var prev = null;
    for (var L = 1; L <= 10; L++) {
      var p = D.pursuitParams(L, PC);
      if (prev) assert(p.speed > prev.speed && p.showTime < prev.showTime, 'L' + L);
      prev = p;
    }
    near(D.pursuitParams(1, PC).showTime, 0.5, 1e-9);
    near(D.pursuitParams(10, PC).showTime, 0.15, 1e-9);
    near(D.pursuitParams(0, PC).showTime, 0.5, 1e-9);
    near(D.pursuitParams(11, PC).showTime, 0.15, 1e-9);
  });

  test('المتابعة: تسلسل عشوائي طويل يبقى داخل الحدود ويطابق القواعد', function () {
    var d = new D.PursuitDifficulty(PC), rng = seeded(42), lvl = 1, streak = 0;
    var outs = ['correct', 'correct', 'correct', 'wrong', 'missed'];
    for (var i = 0; i < 5000; i++) {
      var o = outs[Math.floor(rng() * outs.length)];
      d.record(o);
      if (o === 'correct') { streak++; if (streak === 2) { lvl = Math.min(10, lvl + 1); streak = 0; } }
      else { lvl = Math.max(1, lvl - 1); streak = 0; }
      assert(d.level() === lvl, 'i=' + i);
      assert(d.level() >= 1 && d.level() <= 10);
    }
  });

  test('الجلسة: المستوى يتغير مع الإجابات والسرعة لا تتجاوز الحد الأقصى', function () {
    var s = new ET.pursuit.PursuitSession({
      path: 'circle', speed: 220, maxSpeed: 400, duration: 600,
      symbol: { intervalMin: 1.5, intervalMax: 4, showTime: 0.5, answerTimeout: 1.5 },
      difficulty: new D.PursuitDifficulty(PC), rng: seeded(9)
    });
    s.mover.setArea(1000, 700, 44);
    while (!s.done) {
      s.update(1 / 60);
      if (s.tracker.pending() && s.clock - s.tracker.current().t0 > 0.3) s.press(s.tracker.current().dir);
      assert(s.mover.speed <= 400 + 1e-9, 'speed ' + s.mover.speed);
    }
    var sum = s.summary();
    assert(sum.correct === sum.total && sum.endLevel === 10 && sum.highestLevel === 10, JSON.stringify(sum));
    near(s.showTime, 0.15, 1e-9);
  });

  test('الجلسة: الضغط بدون رمز لا يغير المستوى', function () {
    var s = new ET.pursuit.PursuitSession({
      path: 'circle', speed: 220, duration: 60,
      symbol: { intervalMin: 1.5, intervalMax: 4, showTime: 0.5, answerTimeout: 1.5 },
      difficulty: new D.PursuitDifficulty(PC, 4), rng: seeded(2)
    });
    s.mover.setArea(1000, 700, 44);
    for (var i = 0; i < 10; i++) s.press('up');
    assert(s.difficulty.level() === 4 && s.summary().falsePresses === 10);
  });

  test('عدة أهداف: السرعة أولًا بهدفين، ثم الأهداف من 3 إلى 5', function () {
    var L = D.motLevels(ET.config.difficulty.mot);
    var sp = ET.config.difficulty.mot.speeds;
    for (var i = 0; i < sp.length; i++) assert(L[i].targets === 2 && L[i].speed === sp[i]);
    assert(L[sp.length].targets === 3 && L[L.length - 1].targets === 5);
  });

  test('عدة أهداف: جولتان كاملتان ترفعان، وجولة فيها خطأ تنزل، داخل الحدود', function () {
    var d = new D.MotDifficulty(ET.config.difficulty.mot);
    d.record(true); assert(d.level() === 1);
    d.record(true); assert(d.level() === 2);
    d.record(false); assert(d.level() === 1);
    d.record(false); assert(d.level() === 1);
    for (var i = 0; i < 100; i++) d.record(true);
    assert(d.level() === d.levels.length && d.params().targets === 5);
  });

  // ---- المرحلة 4: عدة أهداف ----
  var MC = ET.config.mot;

  function newMot(seed, startLevel) {
    var s = new ET.mot.MotSession({
      balls: MC.balls, ballRadius: MC.ballRadius, minGap: MC.minGap, edgePadding: MC.edgePadding,
      highlightTime: MC.highlightTime, moveTime: MC.moveTime, feedbackTime: MC.feedbackTime,
      rounds: MC.rounds, maxSpeed: 700, rng: seeded(seed),
      difficulty: new D.MotDifficulty(ET.config.difficulty.mot, startLevel)
    });
    s.setArea(1280, 720);
    return s;
  }

  function playSession(s, answer, hz, onFrame) {
    var guard = 0;
    while (!s.done && guard++ < 200000) {
      s.update(1 / hz);
      if (onFrame) onFrame(s);
      if (s.phase === 'select') answer(s);
    }
  }

  test('10 جولات كاملة بدون تداخل ولا خروج، على كل المستويات', function () {
    for (var lvl = 1; lvl <= 8; lvl++) {
      var s = newMot(lvl * 11, lvl), worst = Infinity, out = false;
      playSession(s, function (ss) {
        ss.current.targets.forEach(function (i) { ss.select(i); });
      }, 60, function (ss) {
        var c = ss.field.check();
        worst = Math.min(worst, c.minEdge);
        if (!c.inside) out = true;
      });
      assert(s.rounds.length === 10, 'rounds ' + s.rounds.length);
      assert(!out, 'خرجت دائرة، مستوى ' + lvl);
      assert(worst >= MC.minGap - 0.5, 'تداخل: أقل مسافة ' + worst.toFixed(2) + ' مستوى ' + lvl);
    }
  });

  test('بدون تداخل على معدلات تحديث مختلفة وإطارات كبيرة', function () {
    [30, 60, 144, 10].forEach(function (hz) {
      var f = new ET.mot.MotField({ balls: 8, ballRadius: 22, minGap: 6, edgePadding: 12, rng: seeded(hz) });
      f.setArea(900, 600);
      f.place(280);
      for (var i = 0; i < hz * 60; i++) {
        f.step(1 / hz);
        var c = f.check();
        assert(c.inside && c.minEdge >= 5.5, hz + 'Hz i=' + i + ' minEdge=' + c.minEdge.toFixed(2));
      }
    });
  });

  test('بعد تغيير حجم الشاشة تبقى الدوائر داخلها بدون تداخل', function () {
    var f = new ET.mot.MotField({ balls: 8, ballRadius: 22, minGap: 6, edgePadding: 12, rng: seeded(5) });
    f.setArea(1280, 720); f.place(200);
    var sizes = [[600, 400], [1920, 1080], [500, 500], [1280, 720]];
    sizes.forEach(function (sz) {
      for (var i = 0; i < 200; i++) f.step(1 / 60);
      f.setArea(sz[0], sz[1]);
      for (i = 0; i < 600; i++) {
        f.step(1 / 60);
        var c = f.check();
        assert(c.inside && c.minEdge >= 5.5, sz + ' minEdge=' + c.minEdge.toFixed(2));
      }
    });
  });

  test('السرعة تبقى ثابتة على سرعة المستوى بعد التصادمات', function () {
    var f = new ET.mot.MotField({ balls: 8, ballRadius: 22, minGap: 6, edgePadding: 12, rng: seeded(8) });
    f.setArea(700, 500); f.place(240);
    for (var i = 0; i < 3000; i++) f.step(1 / 60);
    f.balls.forEach(function (b) { near(Math.hypot(b.vx, b.vy), 240, 1e-6); });
  });

  test('الحركة 8 ثوانٍ بالضبط والتمييز ثانيتان', function () {
    var s = newMot(3);
    var tMove = null, t = 0, moved = 0, f = s.field;
    while (s.phase !== 'select') {
      var before = f.balls[0].x + f.balls[0].y;
      s.update(1 / 100); t += 1 / 100;
      if (s.phase === 'move' && tMove === null) tMove = t;
      if (f.balls[0].x + f.balls[0].y !== before) moved += 1 / 100;
    }
    near(tMove, 2, 0.011, 'بداية الحركة');
    near(moved, 8, 0.011, 'مدة الحركة');
  });

  test('الاختيار: يتوقف عند عدد الأهداف، ويحسب الصحيحة، والنقر الثاني يلغي', function () {
    var s = newMot(4);
    assert(s.select(0) === false, 'لا اختيار قبل التوقف');
    while (s.phase !== 'select') s.update(1 / 60);
    var t = s.current.targets, non = [];
    for (var i = 0; i < 8; i++) if (t.indexOf(i) === -1) non.push(i);
    s.select(non[0]); s.select(non[0]);
    assert(s.current.selected.length === 0, 'إلغاء');
    s.select(t[0]); s.select(non[1]);
    assert(s.phase === 'feedback' && s.rounds[0].correct === 1 && !s.rounds[0].perfect);
  });

  test('الملخص: الاختيارات الصحيحة ونسبة الجولات الكاملة، والمستوى يتبع القواعد', function () {
    var s = newMot(6), n = 0;
    playSession(s, function (ss) {
      n++;
      var t = ss.current.targets;
      if (n % 3 === 0) { // جولة فيها خطأ
        for (var i = 0; i < 8; i++) if (t.indexOf(i) === -1) { ss.select(i); break; }
        for (var j = 1; j < t.length; j++) ss.select(t[j]);
      } else t.forEach(function (i) { ss.select(i); });
    }, 60);
    var sum = s.summary();
    assert(sum.rounds === 10 && sum.perfectRounds === 7, JSON.stringify(sum));
    near(sum.perfectRate, 0.7, 1e-9);
    assert(sum.correct === sum.possible - 3);
    // 1→(2 كاملة)2→خطأ 1→2 كاملة 2→خطأ 1→2 كاملة 2→خطأ 1→كاملة واحدة 1
    assert(sum.endLevel === 1 && sum.highestLevel === 2, JSON.stringify(sum));
  });

  // ---- المرحلة 5: الحفظ والسلامة ----
  function memBackend() {
    var m = {};
    return {
      getItem: function (k) { return k in m ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      raw: m
    };
  }

  test('الحفظ: النتائج والمستوى والإعدادات تبقى عند فتح البرنامج من جديد', function () {
    var b = memBackend();
    var s1 = ET.storage.createStore(b);
    assert(s1.addSession({ mode: 'pursuit', duration: 60, accuracy: 0.8, highestLevel: 3, endLevel: 3 }));
    s1.setLevel('pursuit', 3);
    s1.setSettings({ size: 'large', maxSpeed: 400 });
    s1.markHelpSeen('mot');
    var s2 = ET.storage.createStore(b); // "إعادة فتح"
    assert(s2.sessions('pursuit').length === 1 && s2.sessions('pursuit')[0].accuracy === 0.8);
    assert(s2.getLevel('pursuit') === 3 && s2.getSettings().maxSpeed === 400 && s2.getSettings().size === 'large');
    assert(s2.seenHelp('mot') && !s2.seenHelp('pursuit'));
  });

  test('الحفظ: آخر جلسة للمقارنة بنفس النمط والمدة', function () {
    var s = ET.storage.createStore(memBackend());
    s.addSession({ mode: 'pursuit', duration: 60, id: 1 });
    s.addSession({ mode: 'pursuit', duration: 180, id: 2 });
    s.addSession({ mode: 'mot', id: 3 });
    s.addSession({ mode: 'pursuit', duration: 60, id: 4 });
    assert(s.lastComparable('pursuit', 60).id === 4);
    assert(s.lastComparable('pursuit', 180).id === 2);
    assert(s.lastComparable('pursuit', 300) === null);
    assert(s.lastComparable('mot', null).id === 3);
  });

  test('الحفظ: مسح النتائج يحذف الجلسات والمستويات ويبقي الإعدادات', function () {
    var b = memBackend(), s = ET.storage.createStore(b);
    s.addSession({ mode: 'mot', highestLevel: 4 }); s.setLevel('mot', 4); s.setSettings({ size: 'small' });
    s.clearResults();
    var s2 = ET.storage.createStore(b);
    assert(s2.sessions().length === 0 && s2.getLevel('mot') === null && s2.getSettings().size === 'small');
    assert(s2.highestLevel('mot') === null);
  });

  test('الحفظ: فشل التخزين لا يوقف البرنامج والبيانات تبقى في الذاكرة', function () {
    var bad = { getItem: function () { throw new Error('denied'); }, setItem: function () { throw new Error('quota'); } };
    var s = ET.storage.createStore(bad);
    assert(!s.available());
    assert(s.addSession({ mode: 'pursuit', duration: 60 }) === false);
    assert(s.sessions().length === 1, 'في الذاكرة');
    var none = ET.storage.createStore(null);
    none.addSession({ mode: 'mot' });
    assert(!none.available() && none.sessions().length === 1);
  });

  test('الحفظ: بيانات تالفة تبدأ من جديد بدون خطأ', function () {
    var b = memBackend();
    b.setItem(ET.storage.KEY, '{not json');
    var s = ET.storage.createStore(b);
    assert(s.sessions().length === 0);
    b.setItem(ET.storage.KEY, JSON.stringify({ sessions: 'x', levels: null }));
    s = ET.storage.createStore(b);
    assert(s.sessions().length === 0 && s.getLevel('mot') === null);
  });

  test('الحفظ: أعلى مستوى عبر الجلسات لكل نمط', function () {
    var s = ET.storage.createStore(memBackend());
    s.addSession({ mode: 'pursuit', highestLevel: 4 });
    s.addSession({ mode: 'pursuit', highestLevel: 7 });
    s.addSession({ mode: 'pursuit', highestLevel: 5 });
    s.addSession({ mode: 'mot', highestLevel: 2 });
    assert(s.highestLevel('pursuit') === 7 && s.highestLevel('mot') === 2);
  });

  test('المقارنة: أفضل/أقل/نفسها حسب اتجاه المقياس', function () {
    var c = ET.stats.compare;
    assert(c(0.8, 0.6, true) === 'better' && c(0.5, 0.6, true) === 'worse');
    assert(c(0.3, 0.4, false) === 'better' && c(0.5, 0.4, false) === 'worse');
    assert(c(1, 1, true) === 'same' && c(null, 1, true) === null && c(1, undefined, true) === null);
  });

  test('الاستراحة: تُقترح بعد 10 دقائق متواصلة مرة واحدة، والراحة الطويلة تصفّر', function () {
    var t = ET.stats.createBreakTimer(600, 120), fired = 0;
    for (var i = 0; i < 599 * 60; i++) if (t.addActive(1 / 60)) fired++;
    assert(fired === 0);
    for (i = 0; i < 120; i++) if (t.addActive(1 / 60)) fired++;
    assert(fired === 1, 'مرة واحدة');
    t = ET.stats.createBreakTimer(600, 120);
    t.addActive(300); t.rest(60);
    assert(t.active() === 300, 'راحة قصيرة لا تصفّر');
    t.rest(120);
    assert(t.active() === 0);
    assert(t.addActive(0) === false && t.active() === 0, 'وقت الإيقاف (dt=0) لا يُحسب');
  });

  test('الإيقاف المؤقت لا يؤثر على القياس (المتابعة)', function () {
    // جلستان متطابقتان؛ الثانية فيها توقف طويل (إطارات dt=0) في منتصف الرمز
    function runWithPause(pauseFrames) {
      var s = new ET.pursuit.PursuitSession({
        path: 'figure8', speed: 220, duration: 30,
        symbol: { intervalMin: 1.5, intervalMax: 4, showTime: 0.5, answerTimeout: 1.5 },
        difficulty: new D.PursuitDifficulty(PC), rng: seeded(77)
      });
      s.mover.setArea(1000, 700, 44);
      var paused = false, done = false;
      while (!s.done) {
        if (s.tracker.pending() && !done && s.clock - s.tracker.current().t0 > 0.2) {
          for (var k = 0; k < pauseFrames; k++) s.update(0); // متوقف
          done = true;
        }
        s.update(1 / 60);
        if (s.tracker.pending() && s.clock - s.tracker.current().t0 > 0.6) s.press(s.tracker.current().dir);
      }
      return { sum: s.summary(), pos: s.mover.position(), clock: s.clock };
    }
    var a = runWithPause(0), b = runWithPause(60 * 120); // دقيقتين توقف
    assert(JSON.stringify(a.sum) === JSON.stringify(b.sum), JSON.stringify(a.sum) + ' vs ' + JSON.stringify(b.sum));
    assert(a.pos.x === b.pos.x && a.pos.y === b.pos.y && a.clock === b.clock);
  });

  test('الإيقاف المؤقت لا يؤثر على القياس (عدة أهداف)', function () {
    var s = newMot(12);
    while (s.phase !== 'move') s.update(1 / 60);
    var before = JSON.stringify(s.field.balls), t = s.t;
    for (var i = 0; i < 5000; i++) s.update(0);
    assert(JSON.stringify(s.field.balls) === before && s.t === t && s.phase === 'move');
  });

  // ---- السرعة اليدوية ----
  test('السرعة اليدوية: المتابعة بسرعة ثابتة والمستوى يغير مدة الظهور فقط', function () {
    var s = new ET.pursuit.PursuitSession({
      path: 'circle', speed: 150, maxSpeed: 700, fixedSpeed: 150, duration: 120,
      symbol: { intervalMin: 1.5, intervalMax: 4, showTime: 0.5, answerTimeout: 1.5 },
      difficulty: new D.PursuitDifficulty(PC), rng: seeded(31)
    });
    s.mover.setArea(1000, 700, 44);
    while (!s.done) {
      s.update(1 / 60);
      if (s.tracker.pending()) s.press(s.tracker.current().dir);
      assert(s.mover.speed === 150, 'speed ' + s.mover.speed);
    }
    assert(s.difficulty.level() > 3 && s.showTime < 0.5, 'level ' + s.difficulty.level());
  });

  test('السرعة اليدوية: الكور بسرعة ثابتة وعدد الأهداف يتبع المستوى، ولا تتجاوز الحد الأقصى', function () {
    var s = new ET.mot.MotSession({
      balls: MC.balls, ballRadius: MC.ballRadius, minGap: MC.minGap, edgePadding: MC.edgePadding,
      highlightTime: MC.highlightTime, moveTime: MC.moveTime, feedbackTime: MC.feedbackTime,
      rounds: 10, maxSpeed: 700, fixedSpeed: 90, rng: seeded(4),
      difficulty: new D.MotDifficulty(ET.config.difficulty.mot, 6)
    });
    s.setArea(1280, 720);
    playSession(s, function (ss) {
      assert(ss.field.speed === 90 && ss.current.speed === 90);
      ss.current.targets.forEach(function (i) { ss.select(i); });
    }, 60, function (ss) {
      ss.field.balls.forEach(function (b) { near(Math.hypot(b.vx, b.vy), 90, 1e-6); });
    });
    assert(s.rounds[s.rounds.length - 1].targets.length > 3);
    var capped = new ET.mot.MotSession({
      balls: 8, ballRadius: 22, minGap: 6, edgePadding: 12, highlightTime: 2, moveTime: 8,
      feedbackTime: 1.5, rounds: 1, maxSpeed: 300, fixedSpeed: 650, rng: seeded(1),
      difficulty: new D.MotDifficulty(ET.config.difficulty.mot)
    });
    capped.setArea(1000, 700);
    assert(capped.field.speed === 300);
  });

  // ---- إراحة العين ----
  var RC = ET.config.relief;

  test('الإراحة: تمر على كل التمارين بالترتيب وبوقتها', function () {
    var s = new ET.relief.ReliefSession(RC.steps, RC.introTime), t = 0, starts = [], last = -1;
    while (!s.done) {
      if (s.phase === 'run' && s.index !== last) { starts.push(t); last = s.index; }
      s.update(1 / 100); t += 1 / 100;
    }
    assert(starts.length === RC.steps.length, 'عدد ' + starts.length);
    near(t, s.totalTime(), 0.05, 'الوقت الكلي');
    var expect = RC.introTime;
    for (var i = 0; i < starts.length; i++) {
      near(starts[i], expect, 0.02, 'بداية ' + i);
      expect += RC.steps[i].duration + RC.introTime;
    }
  });

  test('الإراحة: الصوت فقط عند نهاية التمارين اللي فيها tone', function () {
    var s = new ET.relief.ReliefSession(RC.steps, RC.introTime), tones = [];
    while (!s.done) { var e = s.update(1 / 60); if (e && e.tone) tones.push(e.kind); }
    var expected = RC.steps.filter(function (x) { return x.tone; }).map(function (x) { return x.kind; });
    assert(JSON.stringify(tones) === JSON.stringify(expected), JSON.stringify(tones));
  });

  test('الإراحة: Enter يتخطى التعليمات ثم التمرين، والإيقاف لا يقدّم الوقت', function () {
    var s = new ET.relief.ReliefSession(RC.steps, RC.introTime);
    s.skip(); assert(s.phase === 'run' && s.index === 0);
    s.update(1); for (var i = 0; i < 1000; i++) s.update(0);
    near(s.t, 1, 1e-9);
    s.skip(); assert(s.phase === 'intro' && s.index === 1);
    for (i = 0; i < 2 * RC.steps.length; i++) s.skip();
    assert(s.done && s.step() === null);
  });

  test('الإراحة: حركة النقطة ناعمة وداخل [-1, 1] وتبدأ من المنتصف', function () {
    ['horizontal', 'vertical', 'circle'].forEach(function (p) {
      var prev = ET.relief.trackPoint(p, 0, 8);
      near(prev.x, 0, 1e-9); near(prev.y, 0, 1e-9);
      for (var t = 0.01; t < 40; t += 0.01) {
        var q = ET.relief.trackPoint(p, t, 8);
        assert(Math.abs(q.x) <= 1 + 1e-9 && Math.abs(q.y) <= 1 + 1e-9, p + ' خارج');
        assert(Math.hypot(q.x - prev.x, q.y - prev.y) < 0.02, p + ' قفزة عند ' + t.toFixed(2));
        prev = q;
      }
    });
  });

  test('الإراحة: الرمش ناعم بين مفتوح ومغلق، وقريب/بعيد يتبدل كل 5 ثوانٍ', function () {
    near(ET.relief.blinkOpen(0, 3), 1, 1e-9); near(ET.relief.blinkOpen(1.5, 3), 0, 1e-9);
    assert(ET.relief.nearFar(0, 5) === 'near' && ET.relief.nearFar(5.01, 5) === 'far' && ET.relief.nearFar(10.01, 5) === 'near');
  });

  // ---- إصلاحات تجربة المستخدم ----
  test('عدة أهداف: الاختيار بالأرقام، 1 لأقصى دائرة يسارًا، والأرقام ثابتة خلال الجولة', function () {
    var s = newMot(21);
    assert(s.selectLabels() === null && s.selectNumber(1) === false, 'لا أرقام قبل التوقف');
    while (s.phase !== 'select') s.update(1 / 60);
    var L = s.selectLabels(), B = s.field.balls;
    assert(L.length === 8);
    for (var i = 1; i < L.length; i++) assert(B[L[i - 1]].x <= B[L[i]].x, 'ترتيب من اليسار');
    assert(s.selectLabels() === L, 'نفس الأرقام');
    var tg = s.current.targets;
    s.selectNumber(L.indexOf(tg[0]) + 1); s.selectNumber(L.indexOf(tg[0]) + 1);
    assert(s.current.selected.length === 0, 'الضغط مرتين يلغي');
    assert(s.selectNumber(0) === false && s.selectNumber(9) === false);
    tg.forEach(function (t) { s.selectNumber(L.indexOf(t) + 1); });
    assert(s.phase === 'feedback' && s.rounds[0].perfect);
  });

  test('عدة أهداف: الدوائر ما تدخل منطقة النص أعلى الشاشة ولا التلميحات أسفلها', function () {
    var s = new ET.mot.MotSession({
      balls: 8, ballRadius: 22, minGap: 6, edgePadding: 12, topInset: 72, bottomInset: 40,
      highlightTime: 2, moveTime: 8, feedbackTime: 1.5, rounds: 10, maxSpeed: 700, rng: seeded(3),
      difficulty: new D.MotDifficulty(ET.config.difficulty.mot, 5)
    });
    s.setArea(900, 600);
    playSession(s, function (ss) { ss.current.targets.forEach(function (i) { ss.select(i); }); }, 60, function (ss) {
      ss.field.balls.forEach(function (b) {
        assert(b.y - 22 >= 72 - 1e-6, 'دخلت منطقة النص: ' + b.y.toFixed(1));
        assert(b.y + 22 <= 600 - 40 + 1e-6, 'دخلت منطقة التلميحات: ' + b.y.toFixed(1));
      });
    });
  });

  test('المسار الأفقي: هامش آمن، الكرة في وسط الشاشة فقط', function () {
    var span = ET.config.pursuit.horizontalSpan;
    [[1920, 1080], [2560, 1440], [800, 600]].forEach(function (sz) {
      var m = new M('horizontal', 300);
      m.setArea(sz[0], sz[1], 44);
      var minX = Infinity, maxX = -Infinity;
      for (var i = 0; i < 2000; i++) { m.step(1 / 60); var p = m.position(); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); }
      assert(minX >= sz[0] * (1 - span) / 2 - 1 && maxX <= sz[0] * (1 + span) / 2 + 1, sz + ': ' + minX.toFixed(0) + '..' + maxX.toFixed(0));
    });
  });

  test('الشرح: "لا تعرض مرة أخرى" يُحفظ ويمكن إلغاؤه', function () {
    var b = memBackend(), s = ET.storage.createStore(b);
    s.setHelpSeen('mot', true);
    assert(ET.storage.createStore(b).seenHelp('mot'));
    s.setHelpSeen('mot', false);
    assert(!ET.storage.createStore(b).seenHelp('mot'));
  });

  ET.testResults = results;
})();
